# pylint: skip-file
"""
Comprehensive test suite for multi-tenant functionality
"""

from core.admin import NoteTemplateAdmin
from core.models import (
    GenericTerm,
    Manufacturer,
    NoteTemplate,
    Product,
    Workplace,
    WorkplaceTermMapping,
)
from core.permissions import TenantTemplatePermission
from django.contrib.auth import get_user_model
from django.http import HttpRequest
from django.test import TransactionTestCase
from django_tenants.test.cases import TenantTestCase
from django_tenants.utils import get_public_schema_name, schema_context

from .models import Domain, Tenant, TenantUser, WebhookLog
from .views import WordPressWebhookView

User = get_user_model()


class TenantModelTest(TenantTestCase):
    """
    Test tenant model functionality with schema isolation
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # Create test tenant
        cls.tenant = cls.get_test_tenant_domain().tenant

    def test_tenant_creation(self):
        """Test tenant schema creation"""
        self.assertIsNotNone(self.tenant)
        self.assertTrue(self.tenant.schema_name)
        self.assertEqual(self.tenant.name, "test")

    def test_tenant_admin_creation(self):
        """Test tenant admin user creation in tenant schema"""
        # Create admin user in tenant schema
        admin_user = User.objects.create_user(
            email="admin@test.com",
            username="admin@test.com",
            full_name="Test Admin",
            role="Tenant Admin",
            password="testpass123",  # nosec B106  # Test password
        )

        # Create tenant user relationship
        tenant_user = TenantUser.objects.create(
            user=admin_user,
            tenant=self.tenant,
            role="tenant_admin",
            is_primary_admin=True,
        )

        self.assertEqual(tenant_user.user.email, "admin@test.com")
        self.assertTrue(tenant_user.is_primary_admin)
        self.assertEqual(tenant_user.role, "tenant_admin")

    def test_template_isolation(self):
        """Test that tenant templates are isolated from global templates"""
        # Create a tenant template
        tenant_template = NoteTemplate.objects.create(
            template_name="Tenant Template",
            template_content="Test content",
            scope="TENANT",
            is_global_template=False,
        )

        self.assertFalse(tenant_template.is_global_template)
        self.assertEqual(tenant_template.scope, "TENANT")

        # Verify it exists in tenant schema
        tenant_templates = NoteTemplate.objects.filter(is_global_template=False)
        self.assertIn(tenant_template, tenant_templates)


class WebhookIntegrationTest(TransactionTestCase):
    """
    Test WordPress webhook integration
    """

    def setUp(self):
        self.webhook_data = {
            "event": "subscription_created",
            "user": {
                "email": "test@example.com",
                "full_name": "Dr. Test User",
                "wp_user_id": 123,
                "phone": "+1234567890",
            },
            "subscription": {"id": "sub_123", "plan": "premium", "status": "active"},
            "organization": {
                "name": "Test Dental Practice",
                "subdomain": "test-dental",
            },
        }

    def test_webhook_tenant_creation(self):
        """Test tenant creation via webhook"""
        webhook_view = WordPressWebhookView()

        # Mock request object
        class MockRequest:
            def __init__(self, data):
                self.data = data

        request = MockRequest(self.webhook_data)
        response = webhook_view.post(request)

        # Verify response
        self.assertEqual(response.status_code, 201)
        response_data = response.data

        # Verify tenant was created
        self.assertIn("tenant_id", response_data)
        self.assertIn("domain", response_data)
        self.assertEqual(response_data["status"], "success")

        # Verify tenant exists
        tenant = Tenant.objects.get(id=response_data["tenant_id"])
        self.assertEqual(tenant.name, "Test Dental Practice")
        self.assertEqual(tenant.wp_user_id, 123)

        # Verify domain exists
        domain = Domain.objects.get(tenant=tenant)
        self.assertEqual(domain.domain, "test-dental.dentalnote.ai")
        self.assertTrue(domain.is_primary)

    def test_webhook_validation(self):
        """Test webhook payload validation"""
        # Test invalid event type
        invalid_data = self.webhook_data.copy()
        invalid_data["event"] = "invalid_event"

        webhook_view = WordPressWebhookView()

        class MockRequest:
            def __init__(self, data):
                self.data = data

        request = MockRequest(invalid_data)
        response = webhook_view.post(request)

        self.assertEqual(response.status_code, 400)
        self.assertIn("error", response.data)

    def test_webhook_logging(self):
        """Test webhook request logging"""
        initial_log_count = WebhookLog.objects.count()

        webhook_view = WordPressWebhookView()

        class MockRequest:
            def __init__(self, data):
                self.data = data

        request = MockRequest(self.webhook_data)
        webhook_view.post(request)

        # Verify log was created
        self.assertEqual(WebhookLog.objects.count(), initial_log_count + 1)

        log = WebhookLog.objects.latest("created_at")
        self.assertEqual(log.webhook_type, "wordpress_webhook")
        self.assertEqual(log.payload, self.webhook_data)


class CrossSchemaReferenceTest(TenantTestCase):
    """
    Test cross-schema reference handling
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.tenant = cls.get_test_tenant_domain().tenant

    def test_global_template_reference(self):
        """Test cross-schema template reference"""
        # Create global template in public schema
        with schema_context(get_public_schema_name()):
            global_template = NoteTemplate.objects.create(
                template_name="Global Template",
                template_content="Global content",
                scope="GLOBAL",
                is_global_template=True,
                global_template_version=1,
            )
            global_template_id = global_template.id

        # Create tenant template referencing global template
        tenant_template = NoteTemplate.objects.create(
            template_name="Tenant Copy",
            template_content="Copied content",
            scope="TENANT",
            is_global_template=False,
            parent_global_template_id=global_template_id,
            global_template_version=1,
        )

        # Test cross-schema reference
        parent = tenant_template.get_parent_global_template()
        self.assertIsNotNone(parent)
        self.assertEqual(parent.template_name, "Global Template")
        self.assertTrue(parent.is_global_template)

    def test_template_sync_status(self):
        """Test template synchronization status"""
        # Create global template
        with schema_context(get_public_schema_name()):
            global_template = NoteTemplate.objects.create(
                template_name="Sync Test Template",
                template_content="Original content",
                scope="GLOBAL",
                is_global_template=True,
                global_template_version=1,
            )
            global_template_id = global_template.id

        # Create tenant template
        tenant_template = NoteTemplate.objects.create(
            template_name="Sync Test Copy",
            template_content="Copied content",
            scope="TENANT",
            is_global_template=False,
            parent_global_template_id=global_template_id,
            global_template_version=1,
            sync_status="synced",
        )

        # Test sync status methods
        self.assertFalse(tenant_template.is_outdated())
        self.assertTrue(tenant_template.can_sync_with_global())

        # Update global template version
        with schema_context(get_public_schema_name()):
            global_template.global_template_version = 2
            global_template.save()

        # Tenant template should now be outdated
        self.assertTrue(tenant_template.is_outdated())


class PermissionTest(TenantTestCase):
    """
    Test schema-aware permissions
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.tenant = cls.get_test_tenant_domain().tenant

    def setUp(self):
        # Create test users
        self.super_admin = User.objects.create_user(
            email="superadmin@test.com",
            username="superadmin@test.com",
            role="Super Admin",
            password="testpass123",  # nosec B106  # Test password
        )

        self.tenant_admin = User.objects.create_user(
            email="tenantadmin@test.com",
            username="tenantadmin@test.com",
            role="Tenant Admin",
            password="testpass123",  # nosec B106  # Test password
        )

        self.dentist = User.objects.create_user(
            email="dentist@test.com",
            username="dentist@test.com",
            role="User",
            dentist_category="General Dentist",  # This makes them a dentist
            password="testpass123",  # nosec B106  # Test password
        )

    def test_schema_aware_permissions(self):
        """Test that permissions respect schema context"""

        # Mock request and view
        request = HttpRequest()
        request.user = self.tenant_admin

        permission = TenantTemplatePermission()

        # In tenant schema, tenant admin should have permission
        self.assertTrue(permission.has_permission(request, None))

        # Test object-level permissions
        tenant_template = NoteTemplate.objects.create(
            template_name="Test Template",
            template_content="Test content",
            scope="TENANT",
            is_global_template=False,
        )

        self.assertTrue(
            permission.has_object_permission(request, None, tenant_template)
        )

    def test_global_template_protection(self):
        """Test that global templates are protected from tenant modification"""

        class MockGlobalTemplate:
            is_global_template = True
            scope = "GLOBAL"

        global_template = MockGlobalTemplate()

        request = HttpRequest()
        request.user = self.tenant_admin

        permission = TenantTemplatePermission()

        # Tenant admin should not be able to modify global templates
        self.assertFalse(
            permission.has_object_permission(request, None, global_template)
        )


class AdminInterfaceTest(TenantTestCase):
    """
    Test admin interface with schema awareness
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.tenant = cls.get_test_tenant_domain().tenant

    def setUp(self):
        self.admin_user = User.objects.create_superuser(
            email="admin@test.com",
            username="admin@test.com",
            password="adminpass123",  # nosec B106  # Test password
        )

    def test_admin_queryset_filtering(self):
        """Test that admin interface filters querysets by schema"""

        # Create templates in tenant schema
        tenant_template = NoteTemplate.objects.create(
            template_name="Tenant Template",
            template_content="Tenant content",
            scope="TENANT",
            is_global_template=False,
        )

        # Test admin queryset
        admin = NoteTemplateAdmin(NoteTemplate, None)
        request = HttpRequest()
        request.user = self.admin_user

        queryset = admin.get_queryset(request)

        # In tenant schema, should only show tenant templates
        self.assertIn(tenant_template, queryset)

        # Should not show global templates (they're in public schema)
        global_templates = queryset.filter(is_global_template=True)
        self.assertEqual(global_templates.count(), 0)


class DataIsolationTest(TransactionTestCase):
    """
    Test data isolation between tenants
    """

    def test_tenant_data_isolation(self):
        """Test that data is completely isolated between tenants"""
        # Create two tenants
        tenant1 = Tenant.objects.create(schema_name="tenant1", name="Tenant 1")
        tenant2 = Tenant.objects.create(schema_name="tenant2", name="Tenant 2")

        # Create domains
        Domain.objects.create(
            domain="tenant1.test.com", tenant=tenant1, is_primary=True
        )
        Domain.objects.create(
            domain="tenant2.test.com", tenant=tenant2, is_primary=True
        )

        # Create data in tenant1 schema
        with schema_context(tenant1.schema_name):
            template1 = NoteTemplate.objects.create(
                template_name="Tenant 1 Template",
                template_content="Tenant 1 content",
                scope="TENANT",
                is_global_template=False,
            )
            template1_count = NoteTemplate.objects.count()

        # Create data in tenant2 schema
        with schema_context(tenant2.schema_name):
            template2 = NoteTemplate.objects.create(
                template_name="Tenant 2 Template",
                template_content="Tenant 2 content",
                scope="TENANT",
                is_global_template=False,
            )
            template2_count = NoteTemplate.objects.count()

        # Verify isolation - each tenant should only see their own data
        self.assertEqual(template1_count, 1)
        self.assertEqual(template2_count, 1)

        # Verify templates are different
        with schema_context(tenant1.schema_name):
            tenant1_templates = list(NoteTemplate.objects.all())
            self.assertEqual(len(tenant1_templates), 1)
            self.assertEqual(tenant1_templates[0].template_name, "Tenant 1 Template")

        with schema_context(tenant2.schema_name):
            tenant2_templates = list(NoteTemplate.objects.all())
            self.assertEqual(len(tenant2_templates), 1)
            self.assertEqual(tenant2_templates[0].template_name, "Tenant 2 Template")


class ProductMappingTest(TenantTestCase):
    """
    Test tenant-specific product mappings
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.tenant = cls.get_test_tenant_domain().tenant

    def test_tenant_product_isolation(self):
        """Test that tenant product mappings are isolated"""

        # Create test data in tenant schema
        workplace = Workplace.objects.create(
            name="Test Workplace", owner_id=1  # Assume user exists
        )

        # Create manufacturer and product in public schema
        with schema_context(get_public_schema_name()):
            manufacturer = Manufacturer.objects.create(name="Test Manufacturer")
            term = GenericTerm.objects.create(name="Test Product Category")
            product = Product.objects.create(
                name="Test Product", manufacturer=manufacturer
            )
            product.categories.add(term)

        # Create tenant-specific mapping
        mapping = WorkplaceTermMapping.objects.create(
            workplace=workplace,
            placeholder_name="test_product",
            term=term,
            product=product,
            is_default=True,
        )

        self.assertEqual(mapping.workplace.name, "Test Workplace")
        self.assertEqual(mapping.placeholder_name, "test_product")
        self.assertTrue(mapping.is_default)
