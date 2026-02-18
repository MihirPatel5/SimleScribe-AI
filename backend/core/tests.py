from datetime import timedelta
from unittest.mock import patch
import json
import os
from io import StringIO

from django.core.management import call_command
from django.contrib.auth import get_user_model
from django.urls import reverse
from django.utils import timezone
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from .models import (
    Workplace, 
    WorkplaceAccessLog, 
    Manufacturer,
    GenericTerm,
    Product,
    PostOperativeInstruction,
    CareCallInstruction,
    NoteTemplate,
    Placeholder
)

User = get_user_model()


class WorkplaceSecurityTests(APITestCase):
    """Test suite for the Workplace Security Challenge flow."""

    def setUp(self):
        """Set up the test environment."""
        self.user = User.objects.create_user(
            email="coretest@example.com",
            username="coretestuser",
            password="testpassword123",  # nosec B106  # Test password
            is_active=True,
            is_email_verified=True,
            is_mobile_verified=True,
        )
        self.workplace = Workplace.objects.create(
            name="Test Dental Clinic", owner=self.user
        )
        self.workplace.members.add(self.user)

        self.client.force_authenticate(user=self.user)

        self.request_access_url = reverse(
            "workplace-request-access", kwargs={"workplace_id": self.workplace.id}
        )
        self.verify_access_url = reverse(
            "workplace-verify-access", kwargs={"workplace_id": self.workplace.id}
        )
        self.patient_list_url = reverse(
            "patient-list-create", kwargs={"workplace_id": self.workplace.id}
        )

    @patch("core.views.send_sms_otp")
    def test_full_security_flow_and_permission_check(self, mock_send_sms):
        """Test the end-to-end flow: access denied, OTP verification, access granted."""
        # 1. Access to sensitive view is initially denied
        response = self.client.get(self.patient_list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            response.data["detail"],
            "You must verify your identity to access this workplace.",
        )

        # 2. User requests access, and an OTP is sent
        response = self.client.post(self.request_access_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mock_send_sms.assert_called_once()
        log = WorkplaceAccessLog.objects.get(user=self.user, workplace=self.workplace)
        self.assertIsNotNone(log.otp)

        # 3. User verifies with the correct OTP
        response = self.client.post(self.verify_access_url, {"otp": log.otp})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        log.refresh_from_db()
        self.assertIsNotNone(log.last_verified_at)

        # 4. Access to sensitive view is now granted
        response = self.client.get(self.patient_list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_verify_access_invalid_otp(self):
        """Ensure verification fails with an incorrect OTP."""
        WorkplaceAccessLog.objects.create(
            user=self.user, workplace=self.workplace, otp="123456"
        )
        response = self.client.post(self.verify_access_url, {"otp": "654321"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"], "Invalid or expired OTP.")

    def test_permission_denied_for_expired_verification(self):
        """Ensure access is denied if verification is older than 8 hours."""
        eight_hours_ago = timezone.now() - timedelta(hours=8, minutes=1)
        WorkplaceAccessLog.objects.create(
            user=self.user,
            workplace=self.workplace,
            otp="123456",
            last_verified_at=eight_hours_ago,
        )
        response = self.client.get(self.patient_list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class SyncClinicalDataTests(TestCase):
    """Test suite for the Sync Clinical Data management command."""
    
    def setUp(self):
        self.out = StringIO()
        self.temp_file = "temp_test_sync.json"

        # Setup initial data
        self.mfg = Manufacturer.objects.create(name="Test Mfg")
        self.cat = GenericTerm.objects.create(name="Test Category")
        self.ph = Placeholder.objects.create(name="Test Placeholder", tag="{test_ph}")
        
    def tearDown(self):
        if os.path.exists(self.temp_file):
            os.remove(self.temp_file)

    def test_export_creates_valid_json(self):
        """Test that export command generates a valid JSON file with expected structure."""
        prod = Product.objects.create(name="Test Product", manufacturer=self.mfg)
        prod.category.add(self.cat)
        
        call_command(
            "sync_clinical_data", 
            export=self.temp_file, 
            stdout=self.out
        )
        
        self.assertTrue(os.path.exists(self.temp_file))
        
        with open(self.temp_file, "r") as f:
            data = json.load(f)
            
        self.assertIn("metadata", data)
        self.assertIn("Products", data)
        self.assertEqual(len(data["Products"]), 1)
        self.assertEqual(data["Products"][0]["name"], "Test Product")

    def test_export_excludes_patient_data(self):
        """Test that the export does not include unrelated models like Patient."""
        call_command(
            "sync_clinical_data", 
            export=self.temp_file, 
            stdout=self.out
        )
        
        with open(self.temp_file, "r") as f:
            data = json.load(f)
            
        expected_keys = {
            "metadata", "Placeholders", "Manufacturers", "GenericTerms", 
            "Products", "PostOpInstructions", "CareCallInstructions", "NoteTemplates"
        }
        self.assertTrue(set(data.keys()).issubset(expected_keys))
        self.assertNotIn("Patients", data)

    def test_dry_run_does_not_commit(self):
        """Test that --dry-run simulates import but rolls back changes."""
        data = {
            "Manufacturers": [{"name": "New Mfg"}],
            "Products": []
        }
        with open(self.temp_file, "w") as f:
            json.dump(data, f)
            
        call_command(
            "sync_clinical_data", 
            import_file=self.temp_file, 
            update=True,
            dry_run=True,
            stdout=self.out
        )
        
        output = self.out.getvalue()
        self.assertIn("DRY RUN COMPLETE", output)
        self.assertFalse(Manufacturer.objects.filter(name="New Mfg").exists())

    def test_import_creates_records(self):
        """Test that import command successfully creates new records."""
        data = {
            "Manufacturers": [{"name": "Imported Mfg"}],
            "GenericTerms": [{"name": "Imported Cat"}],
            "Products": [
                {
                    "name": "Imported Product", 
                    "manufacturer": "Imported Mfg",
                    "categories": ["Imported Cat"]
                }
            ]
        }
        with open(self.temp_file, "w") as f:
            json.dump(data, f)
            
        call_command(
            "sync_clinical_data", 
            import_file=self.temp_file, 
            update=True,
            stdout=self.out
        )
        
        self.assertTrue(Manufacturer.objects.filter(name="Imported Mfg").exists())
        self.assertTrue(Product.objects.filter(name="Imported Product").exists())

    def test_import_updates_existing(self):
        """Test that import --update updates existing records."""
        placeholder = Placeholder.objects.create(name="Old Name", tag="{old}")
        
        data = {
            "Placeholders": [
                {"name": "Old Name", "tag": "{new_tag}", "type": "DICTATION"}
            ]
        }
        with open(self.temp_file, "w") as f:
            json.dump(data, f)
            
        call_command(
            "sync_clinical_data", 
            import_file=self.temp_file, 
            update=True,
            stdout=self.out
        )
        
        placeholder.refresh_from_db()
        self.assertEqual(placeholder.tag, "{new_tag}")

    def test_import_handles_missing_references(self):
        """Test that items with missing dependencies are skipped."""
        data = {
            "Products": [
                {
                    "name": "Orphan Product", 
                    "manufacturer": "NonExistent Mfg",
                    "categories": []
                }
            ]
        }
        with open(self.temp_file, "w") as f:
            json.dump(data, f)
            
        call_command(
            "sync_clinical_data", 
            import_file=self.temp_file, 
            stdout=self.out
        )
        
        self.assertFalse(Product.objects.filter(name="Orphan Product").exists())

    def test_import_rollback_integration(self):
        """Real integration rollback test."""
        data = {
            "Manufacturers": [{"name": "Should Be Rolled Back"}],
            "GenericTerms": [{"name": "Crash Trigger"}] 
        }
        with open(self.temp_file, "w") as f:
            json.dump(data, f)
            
        with patch('core.management.commands.sync_clinical_data.Command._import_generic_terms') as mock_fail:
            mock_fail.side_effect = Exception(" Boom ")
            
            with self.assertRaisesRegex(Exception, " Boom "):
                call_command("sync_clinical_data", import_file=self.temp_file, stdout=self.out)
                
        self.assertFalse(Manufacturer.objects.filter(name="Should Be Rolled Back").exists())

    def test_missing_file_raises_error(self):
        """Test import with non-existent file."""
        call_command(
            "sync_clinical_data", 
            import_file="non_existent_ghost_file.json", 
            stdout=self.out
        )
        self.assertIn("File not found", self.out.getvalue())

    def test_invalid_json_raises_error(self):
        """Test import with invalid JSON content."""
        with open(self.temp_file, "w") as f:
            f.write("This is not JSON")
            
        with self.assertRaises(json.JSONDecodeError):
            call_command(
                "sync_clinical_data", 
                import_file=self.temp_file, 
                stdout=self.out
            )
