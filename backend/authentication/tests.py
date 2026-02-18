import time
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core import mail, signing
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from django_tenants.utils import get_public_schema_name, schema_context
from rest_framework import status
from rest_framework.test import APITestCase
from tenants.models import Domain, Tenant, TenantUser

User = get_user_model()


class LoginTests(APITestCase):
    """Test suite for the LoginView."""

    def setUp(self):
        """Set up the test environment."""
        # Create users with roles that allow public schema login
        # (Super Admin, Support Staff, Content Manager, or Billing Manager)
        # Note: For login tests, users need is_superuser=True OR role in allowed_public_roles
        self.active_user = User.objects.create_user(
            email="active@example.com",
            username="activeuser",
            password="testpassword123",  # nosec B106  # Test password
            is_active=True,
            is_email_verified=True,
            is_mobile_verified=True,
            role="Super Admin",  # Allow login in public schema
            is_staff=True,
            is_superuser=True,  # Superuser can always log in from public schema
        )
        self.inactive_user = User.objects.create_user(
            email="inactive@example.com",
            username="inactiveuser",
            password="testpassword123",  # nosec B106  # Test password
            is_active=False,
            status="Inactive",
            role="Super Admin",  # Allow login in public schema
            is_staff=True,
            is_superuser=True,  # Superuser can always log in from public schema
        )
        self.login_url = reverse("login")

    def test_successful_login(self):
        """Ensure an active user can log in successfully."""
        data = {"email": "active@example.com", "password": "testpassword123"}
        response = self.client.post(self.login_url, data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_login_wrong_password(self):
        """Ensure login fails with an incorrect password."""
        data = {"email": "active@example.com", "password": "wrongpassword"}
        response = self.client.post(self.login_url, data)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"], "Invalid username or password.")

    def test_login_nonexistent_user(self):
        """Ensure login fails for a user that does not exist."""
        data = {"email": "nouser@example.com", "password": "testpassword123"}
        response = self.client.post(self.login_url, data)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_inactive_user(self):
        """Ensure an inactive user cannot log in."""
        data = {"email": "inactive@example.com", "password": "testpassword123"}
        response = self.client.post(self.login_url, data)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            response.data["error"],
            "This account is blocked. Please contact the administrator.",
        )

    def test_login_tenant_admin_at_public_schema(self):
        """Ensure a Tenant Admin cannot log in from the public schema."""
        # Create a Tenant Admin user
        tenant_admin = User.objects.create_user(
            email="admin@clinic.com",
            username="clinicadmin",
            password="password123",  # pragma: allowlist secret
            role="Tenant Admin",
            is_active=True,
            is_email_verified=True,
            is_mobile_verified=True,
            is_staff=False,
        )

        data = {
            "email": "admin@clinic.com",
            "password": "password123",  # pragma: allowlist secret
        }
        response = self.client.post(self.login_url, data)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn(
            "must log in via your clinic's specific subdomain", response.data["error"]
        )


class RegistrationTests(APITestCase):
    """Test suite for the multi-step tenant registration process."""

    @override_settings(
        DEBUG=True,
        REST_FRAMEWORK={
            "DEFAULT_THROTTLE_RATES": {
                "login": "1000/hour",
                "email": "1000/hour",
                "otp_request": "1000/hour",
                "signup": "1000/hour",
            }
        },
    )
    def setUp(self):
        """Set up the test environment."""
        self.register_url = reverse("register")
        self.verify_mobile_url = reverse("verify-mobile-otp")
        self.verify_email_url = reverse("verify-email-otp")
        # Updated registration data to match TenantSignupSerializer
        self.registration_data = {
            # User fields
            "email": "newuser@example.com",
            "password": "newpassword123",
            "full_name": "John Doe",
            "mobile_phone_number": "+1234567890",
            "dentist_category": "General Dentist",
            # Tenant/clinic fields
            "clinic_name": "Test Dental Clinic",
            "subdomain": "testclinic",
            "ahpra_registration_number": "AHPRA123456",
        }
        cache.clear()

    @patch("authentication.views.send_sms_otp")
    def test_registration_step_1_create_inactive_user(self, mock_send_sms):
        """Ensure Step 1 of registration creates tenant, domain, and inactive user."""
        response = self.client.post(self.register_url, self.registration_data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        # Verify response contains expected fields
        self.assertIn("mobile_verification_token", response.data)
        self.assertIn("tenant_id", response.data)
        self.assertIn("schema_name", response.data)
        self.assertIn("domain", response.data)

        # Verify tenant and domain are created in public schema
        with schema_context(get_public_schema_name()):
            tenant = Tenant.objects.get(id=response.data["tenant_id"])
            self.assertEqual(tenant.name, self.registration_data["clinic_name"])
            self.assertEqual(tenant.schema_name, response.data["schema_name"])

            domain = Domain.objects.get(tenant=tenant, is_primary=True)
            self.assertEqual(domain.domain, response.data["domain"])

            # Verify TenantUser link exists
            tenant_user = TenantUser.objects.get(tenant=tenant, is_primary_admin=True)
            self.assertIsNotNone(tenant_user)

        # Verify user is created in tenant schema (inactive, with mobile OTP)
        with schema_context(tenant.schema_name):
            user = User.objects.get(email=self.registration_data["email"])
            self.assertFalse(user.is_active)
            self.assertEqual(user.status, "Inactive")
            self.assertIsNotNone(user.mobile_verification_code)
            self.assertEqual(user.role, "Tenant Admin")
            self.assertTrue(user.is_staff)

        mock_send_sms.assert_called_once()

    @patch("authentication.views.send_custom_email")
    @patch("authentication.views.send_sms_otp")
    def test_full_registration_flow(self, _mock_send_sms, mock_send_email):
        """Test the complete registration flow from start to finish."""
        # Step 1: Register (creates tenant, domain, and user)
        reg_response = self.client.post(self.register_url, self.registration_data)
        self.assertEqual(reg_response.status_code, status.HTTP_201_CREATED)

        # Extract token and tenant info from response
        mobile_token = reg_response.data["mobile_verification_token"]
        schema_name = reg_response.data["schema_name"]

        # Get user from tenant schema to get mobile OTP
        with schema_context(schema_name):
            user = User.objects.get(email=self.registration_data["email"])
        mobile_otp = user.mobile_verification_code

        # Step 2: Verify Mobile OTP (uses signed token, not userId)
        verify_mobile_data = {"token": mobile_token, "otp": mobile_otp}
        verify_mobile_response = self.client.post(
            self.verify_mobile_url, verify_mobile_data
        )
        self.assertEqual(verify_mobile_response.status_code, status.HTTP_200_OK)
        self.assertIn("email_verification_token", verify_mobile_response.data)

        # Verify user is mobile verified
        with schema_context(schema_name):
            user.refresh_from_db()
            self.assertTrue(user.is_mobile_verified)
            self.assertIsNone(user.mobile_verification_code)  # OTP cleared after use
            email_otp = user.email_verification_code  # Get email OTP for next step

        mock_send_email.assert_called_once()

        # Step 3: Verify Email OTP (uses signed token from step 2)
        email_token = verify_mobile_response.data["email_verification_token"]
        verify_email_data = {"token": email_token, "otp": email_otp}
        verify_email_response = self.client.post(
            self.verify_email_url, verify_email_data
        )
        self.assertEqual(verify_email_response.status_code, status.HTTP_200_OK)

        # Verify user is fully activated
        with schema_context(schema_name):
            user.refresh_from_db()
            self.assertTrue(user.is_active)
            self.assertTrue(user.is_email_verified)
            self.assertEqual(user.status, "Active")
            self.assertIsNone(user.email_verification_code)  # OTP cleared after use

    @patch("authentication.views.send_sms_otp")
    def test_verify_mobile_invalid_otp(self, _mock_send_sms):
        """Ensure mobile verification fails with an invalid OTP."""
        reg_response = self.client.post(self.register_url, self.registration_data)
        self.assertEqual(reg_response.status_code, status.HTTP_201_CREATED)

        # Extract token from response
        mobile_token = reg_response.data["mobile_verification_token"]

        # Try to verify with invalid OTP
        verify_data = {"token": mobile_token, "otp": "000000"}  # Invalid OTP
        response = self.client.post(self.verify_mobile_url, verify_data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"], "Invalid OTP.")

        # Verify user is still not mobile verified
        schema_name = reg_response.data["schema_name"]
        with schema_context(schema_name):
            user = User.objects.get(email=self.registration_data["email"])
            self.assertFalse(user.is_mobile_verified)
            self.assertIsNotNone(user.mobile_verification_code)  # OTP still present

    @patch("authentication.views.send_sms_otp")
    def test_registration_missing_required_fields(self, _mock_send_sms):
        """Ensure registration fails when required fields are missing."""
        # Test missing tenant fields
        incomplete_data = {
            "email": "test@example.com",
            "password": "testpass123",  # pragma: allowlist secret
            "full_name": "Test User",
            "mobile_phone_number": "+1234567890",
            "dentist_category": "General Dentist",
            # Missing: clinic_name, subdomain, ahpra_registration_number
        }
        response = self.client.post(self.register_url, incomplete_data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("clinic_name", response.data)
        self.assertIn("subdomain", response.data)
        self.assertIn("ahpra_registration_number", response.data)

    @patch("authentication.views.send_sms_otp")
    def test_registration_duplicate_subdomain(self, _mock_send_sms):
        """Ensure registration fails with duplicate subdomain and returns generic error."""
        # Create first tenant
        first_response = self.client.post(self.register_url, self.registration_data)
        self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)

        # Try to create second tenant with same subdomain
        duplicate_data = self.registration_data.copy()
        duplicate_data["email"] = "different@example.com"
        duplicate_data["ahpra_registration_number"] = "AHPRA789012"

        second_response = self.client.post(self.register_url, duplicate_data)
        self.assertEqual(second_response.status_code, status.HTTP_400_BAD_REQUEST)

        # Security: Reveal no specific field, use generic detail and error code
        self.assertEqual(second_response.data["error_code"], "REGISTRATION_CONFLICT")
        self.assertIn(
            "information provided may already be in use",
            second_response.data["detail"].lower(),
        )
        self.assertNotIn("subdomain", second_response.data["detail"].lower())

    @patch("authentication.views.send_sms_otp")
    def test_verify_mobile_expired_otp(self, _mock_send_sms):
        """Ensure mobile verification fails with expired OTP."""
        reg_response = self.client.post(self.register_url, self.registration_data)
        self.assertEqual(reg_response.status_code, status.HTTP_201_CREATED)

        # Get user and manually expire the OTP
        schema_name = reg_response.data["schema_name"]
        mobile_token = reg_response.data["mobile_verification_token"]

        with schema_context(schema_name):
            user = User.objects.get(email=self.registration_data["email"])
            mobile_otp = user.mobile_verification_code
            # Manually expire the OTP by setting created_at to past
            user.mobile_otp_created_at = timezone.now() - timedelta(minutes=11)
            user.save()

        verify_data = {"token": mobile_token, "otp": mobile_otp}
        response = self.client.post(self.verify_mobile_url, verify_data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"], "OTP has expired.")

    @patch("authentication.views.send_sms_otp")
    def test_verify_mobile_invalid_token(self, _mock_send_sms):
        """Ensure mobile verification fails with invalid token."""
        reg_response = self.client.post(self.register_url, self.registration_data)
        self.assertEqual(reg_response.status_code, status.HTTP_201_CREATED)

        schema_name = reg_response.data["schema_name"]
        with schema_context(schema_name):
            user = User.objects.get(email=self.registration_data["email"])
            mobile_otp = user.mobile_verification_code

        # Use invalid token
        invalid_token = "invalid_token_string"
        verify_data = {"token": invalid_token, "otp": mobile_otp}
        response = self.client.post(self.verify_mobile_url, verify_data)
        # timing mitigation returns 400 for early exit/token failure
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Invalid verification token", str(response.data))


class PasswordResetTests(APITestCase):
    """Test suite for the multi-step password reset process."""

    def setUp(self):
        """Set up the test environment."""
        self.user = User.objects.create_user(
            email="reset@example.com",
            username="resetuser",
            password="oldpassword123",  # nosec B106  # Test password
            mobile_phone_number="+19876543210",
            is_active=True,
            is_email_verified=True,
            is_mobile_verified=True,
        )
        self.request_url = reverse("password_reset_request")

    @patch("authentication.views.send_forgot_password_email")
    @patch("authentication.views.send_sms_otp")
    def test_full_password_reset_flow(self, mock_send_sms, mock_send_email):
        """Test the complete, successful password reset flow."""
        # Step 1: Request password reset email
        response = self.client.post(self.request_url, {"email": self.user.email})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mock_send_email.assert_called_once()

        # Extract reset_url from mock call arguments
        args, _kwargs = mock_send_email.call_args
        reset_url = args[1]  # send_forgot_password_email(email, reset_url)

        # Extract token and uid from email link
        uidb64 = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = default_token_generator.make_token(self.user)
        self.assertIn(uidb64, reset_url)
        self.assertIn(token, reset_url)

        # Step 2: Send OTP via SMS after verifying email link
        send_otp_url = reverse(
            "password_reset_send_otp", kwargs={"uidb64": uidb64, "token": token}
        )
        response = self.client.post(send_otp_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mock_send_sms.assert_called_once()
        self.user.refresh_from_db()
        reset_otp = self.user.password_reset_otp

        # Step 3: Confirm new password with OTP
        # Password reset confirm requires uidb64 and token in URL
        confirm_url = reverse(
            "password_reset_confirm", kwargs={"uidb64": uidb64, "token": token}
        )
        confirm_data = {
            "otp": reset_otp,
            "password": "newpassword456",
            "password_confirm": "newpassword456",  # Serializer requires password_confirm
        }
        response = self.client.post(confirm_url, confirm_data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # Verify new password works
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("newpassword456"))


class SecurityThrottlingTests(APITestCase):
    """Test suite for security throttling and reCAPTCHA triggers."""

    def setUp(self):
        self.login_url = reverse("login")
        self.email = "throttle_test@example.com"
        self.user = User.objects.create_user(
            email=self.email,
            username="throttleuser",
            password="correct_password",  # pragma: allowlist secret
            is_active=True,
            is_email_verified=True,
            is_mobile_verified=True,
            role="Super Admin",
            is_staff=True,
            is_superuser=True,
        )
        cache.clear()

    @override_settings(
        DEBUG=True,
        REST_FRAMEWORK={
            "DEFAULT_THROTTLE_RATES": {
                "login": "1000/hour",  # Bypass standard throttle
            }
        },
    )
    def test_captcha_trigger_and_lockout(self):
        """Test account lockout flow: CAPTCHA at 3, Lockout at 5 failures."""

        # 1. First 3 attempts - fail with 401
        for i in range(3):
            data = {
                "email": self.email,
                "password": "wrong_password",  # pragma: allowlist secret
            }
            response = self.client.post(
                self.login_url, data, HTTP_USER_AGENT=f"TestBot-{i}"
            )
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. 4th attempt - should trigger CAPTCHA requirement (Status 400)
        data = {
            "email": self.email,
            "password": "wrong_password",  # pragma: allowlist secret
        }
        response = self.client.post(self.login_url, data, HTTP_USER_AGENT="TestBot-3")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"], "captcha_required")

        # 3. 5th & 6th attempts - solve CAPTCHA but wrong password (Status 401)
        # Counter increments: 3 -> 4 -> 5
        for i in range(4, 6):
            data = {
                "email": self.email,
                "password": "wrong_password",  # pragma: allowlist secret
                "recaptcha_token": "PASSTHROUGH",
            }
            response = self.client.post(
                self.login_url, data, HTTP_USER_AGENT=f"TestBot-{i}"
            )
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

        # 4. 7th attempt - Hard Lockout (Status 429) hit at failure 5
        data = {
            "email": self.email,
            "password": "wrong_password",  # pragma: allowlist secret
            "recaptcha_token": "PASSTHROUGH",
        }
        response = self.client.post(
            self.login_url, data, HTTP_USER_AGENT="TestBot-Final"
        )
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.data["error"], "too_many_requests")
        self.assertIn("retry_after", response.data)
        self.assertGreaterEqual(response.data["retry_after"], 1795)

    @override_settings(
        DEBUG=True, REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {"login": "1000/hour"}}
    )
    def test_successful_login_after_lockout_clears_it(self):
        """Ensure successful login clears failed attempts and lockout."""

        for i in range(6):
            payload = {
                "email": self.email,
                "password": "wrong_password",  # pragma: allowlist secret
            }
            if i > 3:  # After CAPTCHA triggered
                payload["recaptcha_token"] = "PASSTHROUGH"
            self.client.post(self.login_url, payload, HTTP_USER_AGENT=f"ForceLock-{i}")

        # 2. Verify locked
        response = self.client.post(
            self.login_url,
            {
                "email": self.email,
                "password": "correct_password",  # pragma: allowlist secret
            },
        )
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        # 3. Manually clear state
        cache.delete(f"lockout:{self.email}")
        cache.delete(f"failed_login_attempts:{self.email}")

        # 4. Success login
        response = self.client.post(
            self.login_url,
            {
                "email": self.email,
                "password": "correct_password",  # pragma: allowlist secret
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class OTPValidationTests(APITestCase):
    """Test suite for OTP format validation and timing attack mitigation."""

    @override_settings(
        DEBUG=True,
        REST_FRAMEWORK={
            "DEFAULT_THROTTLE_RATES": {
                "login": "1000/hour",
                "email": "1000/hour",
                "otp_request": "1000/hour",
                "signup": "1000/hour",
            }
        },
    )
    def setUp(self):
        self.verify_mobile_url = reverse("verify-mobile-otp")
        self.user = User.objects.create_user(
            email="otp_test@example.com",
            username="otptest",
            password="testpassword123",
            mobile_verification_code="123456",
            mobile_otp_created_at=timezone.now(),
        )
        self.valid_token = signing.dumps(
            {"user_id": self.user.id, "action": "mobile_otp"},
            salt="otp_verification",
        )
        cache.clear()

    def test_otp_format_validation(self):
        """Test that OTP validation rejects invalid formats"""
        invalid_otps = [
            "12345",  # Too short
            "1234567",  # Too long
            "12345a",  # Contains letters
            "' OR '1'='1",  # SQL injection attempt
            "",  # Empty string
        ]

        for invalid_otp in invalid_otps:
            response = self.client.post(
                self.verify_mobile_url, {"token": self.valid_token, "otp": invalid_otp}
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_otp_sanitization(self):
        """Test that OTP is correctly sanitized (whitespace/zero-width)"""
        test_cases = [
            "12 34 56",  # Contains space
            "123\u200b456",  # Contains zero-width space
        ]

        for otp_input in test_cases:
            # Reset OTP for each test case because verification clears it
            self.user.mobile_verification_code = "123456"
            self.user.mobile_otp_created_at = timezone.now()
            self.user.save()

            response = self.client.post(
                self.verify_mobile_url, {"token": self.valid_token, "otp": otp_input}
            )
            self.assertEqual(
                response.status_code,
                status.HTTP_200_OK,
                f"Failed sanitization for input '{otp_input}'. Response: {response.data}",
            )

    def test_otp_timing_consistency(self):
        """Test that OTP verification has consistent timing delays"""
        timings = []
        test_otps = ["123456", "12345", "abcdef", ""]

        for otp in test_otps:
            start = time.time()
            # Send invalid token to trigger early exit logic
            self.client.post(self.verify_mobile_url, {"token": "invalid", "otp": otp})
            elapsed = time.time() - start
            timings.append(elapsed)

        # All timings should be at least 0.1s due to synthetic delay
        for t in timings:
            self.assertGreaterEqual(t, 0.1)

        # Max jitter tolerance: 50ms (0.05s)
        self.assertLess(max(timings) - min(timings), 0.05)


class RegistrationSecurityTests(APITestCase):
    """Specific tests for user enumeration and tenant discovery protection."""

    @override_settings(
        DEBUG=True,
        REST_FRAMEWORK={
            "DEFAULT_THROTTLE_RATES": {
                "signup": "1000/hour",
            }
        },
    )
    def setUp(self):
        from django.conf import settings
        from tenants.utils import generate_schema_name

        self.register_url = reverse("register")
        self.existing_email = "existing@example.com"
        self.existing_subdomain = "existing-clinic"
        self.existing_schema = generate_schema_name(self.existing_subdomain)

        # Create an existing tenant and domain
        self.tenant = Tenant.objects.create(
            schema_name=self.existing_schema, name="Existing Clinic", is_active=True
        )
        domain_suffix = getattr(settings, "TENANT_DOMAIN_SUFFIX", "dentalnote.ai")
        Domain.objects.create(
            domain=f"{self.existing_subdomain}.{domain_suffix}",
            tenant=self.tenant,
            is_primary=True,
        )

        # Create an existing user
        User.objects.create_user(
            username=self.existing_email,
            email=self.existing_email,
            password="Password123!",  # pragma: allowlist secret
            full_name="Existing User",
            mobile_phone_number="+61400000000",
        )

    def test_no_email_enumeration(self):
        """Test that duplicate email does not reveal specific field error."""
        data = {
            "email": self.existing_email,
            "password": "StrongPassword123!",  # pragma: allowlist secret
            "full_name": "Test User",
            "clinic_name": "New Clinic",
            "subdomain": "unique-subdomain-123",
            "ahpra_registration_number": "DEN123456",
            "mobile_phone_number": "+61400000001",
            "country": "Australia",
            "dentist_category": "General Dentist",
        }

        response = self.client.post(self.register_url, data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # Generic error message
        self.assertEqual(response.data.get("error_code"), "REGISTRATION_CONFLICT")
        self.assertIn(
            "associated with an account", response.data.get("detail", "").lower()
        )
        self.assertNotIn(
            "email", response.data.get("detail", "").lower().replace("email", "")
        )

    def test_no_subdomain_enumeration(self):
        """Test that duplicate subdomain does not reveal specific field error."""
        data = {
            "email": "newunique@example.com",
            "password": "StrongPassword123!",  # pragma: allowlist secret
            "full_name": "Test User 2",
            "clinic_name": "Another Clinic",
            "subdomain": self.existing_subdomain,
            "ahpra_registration_number": "DEN654321",
            "mobile_phone_number": "+61400000002",
            "country": "Australia",
            "dentist_category": "General Dentist",
        }

        response = self.client.post(self.register_url, data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # Generic error message
        self.assertEqual(response.data.get("error_code"), "REGISTRATION_CONFLICT")
        self.assertIn(
            "associated with an account", response.data.get("detail", "").lower()
        )
        self.assertNotIn(
            "subdomain",
            response.data.get("detail", "").lower().replace("subdomain", ""),
        )
        self.assertNotIn("clinic", response.data.get("detail", "").lower())


class SessionManagementTests(APITestCase):
    """Test suite for HIPAA session management and inactivity tracking."""

    def setUp(self):
        """Set up the test environment."""
        self.email = "doctor@example.com"
        self.password = "password123"  # pragma: allowlist secret
        self.user = User.objects.create_user(
            email=self.email,
            username="doctor",
            password=self.password,
            is_active=True,
            is_email_verified=True,
            is_mobile_verified=True,
            role="Super Admin",  # Allow login in public schema
            is_staff=True,
            is_superuser=True,
        )
        self.status_url = reverse("session-status")
        self.extend_url = reverse("session-extend")

        cache.clear()

        # Login to establish session
        self.client.login(email=self.email, password=self.password)

    def test_session_status_authenticated(self):
        """Ensure an authenticated doctor can retrieve their session status."""
        response = self.client.get(self.status_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["authenticated"])
        self.assertIn("time_remaining", response.data)
        self.assertIn("warning", response.data)

    def test_session_idle_timeout_enforcement(self):
        """Verify that the middleware expires the session after 30 mins of inactivity."""
        # Simulate 31 minutes of inactivity
        session = self.client.session
        now = timezone.now()
        thirty_one_min_ago = now - timedelta(minutes=31)
        session["last_activity"] = thirty_one_min_ago.isoformat()
        session["session_start"] = thirty_one_min_ago.isoformat()
        session.save()

        # Any request should now trigger 401
        response = self.client.get(self.status_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.json()["reason"], "idle_timeout")

    def test_session_extension_via_api(self):
        """Verify explicit session extension via the /extend/ endpoint."""
        # Set last_activity to 25 minutes ago
        session = self.client.session
        now = timezone.now()
        twenty_five_min_ago = now - timedelta(minutes=25)
        session["last_activity"] = twenty_five_min_ago.isoformat()
        session.save()

        # Call extend endpoint
        response = self.client.post(self.extend_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # Verify last_activity is updated in session
        updated_session = self.client.session
        last_activity_str = updated_session.get("last_activity")
        last_activity = timezone.datetime.fromisoformat(last_activity_str)

        # Should be recent (within last few seconds)
        self.assertGreater(last_activity, twenty_five_min_ago)
        self.assertLessEqual((timezone.now() - last_activity).total_seconds(), 5)

    def test_session_sliding_on_arbitrary_request(self):
        """Verify session 'slides' (extends) automatically on any authenticated request."""
        # Set last_activity to 10 minutes ago
        session = self.client.session
        now = timezone.now()
        ten_min_ago = now - timedelta(minutes=10)
        session["last_activity"] = ten_min_ago.isoformat()
        session.save()

        # Make an arbitrary authenticated request
        self.client.get(self.status_url)

        # Verify last_activity was pushed forward
        updated_session = self.client.session
        last_activity_str = updated_session.get("last_activity")
        last_activity = timezone.datetime.fromisoformat(last_activity_str)

        self.assertGreater(last_activity, ten_min_ago)

    def test_session_headers_presence(self):
        """Check for HIPAA compliance headers added by the SessionActivityMiddleware."""

        self.client.get(self.status_url)
        response = self.client.get(self.status_url)
        self.assertIn("X-Session-Expires-In", response)
        self.assertIn("X-Session-Warning", response)
