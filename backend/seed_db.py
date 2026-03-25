import os
import django
from django.conf import settings
from django.utils import timezone

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'dentalnote.settings')
django.setup()

from tenants.models import Tenant, Domain, TenantUser
from authentication.models import User
from tenants.utils import setup_tenant_default_data

def seed_database():
    print("🚀 Starting database seeding...")

    # 1. Create Public Tenant
    public_tenant, created = Tenant.objects.get_or_create(
        schema_name='public',
        defaults={
            'name': 'SmileScribe AI Public',
            'subscription_status': 'active',
        }
    )
    if created:
        print(f"✅ Created Public Tenant: {public_tenant.name}")
    else:
        print(f"ℹ️ Public Tenant already exists.")

    # 2. Create Public Domain
    public_domain, created = Domain.objects.get_or_create(
        domain='localhost',
        defaults={
            'tenant': public_tenant,
            'is_primary': True,
        }
    )
    if created:
        print(f"✅ Created Public Domain: {public_domain.domain}")
    else:
        print(f"ℹ️ Public Domain already exists.")

    # 3. Create Super Admin User
    admin_email = 'admin@smilescribe.ai'
    admin_user, created = User.objects.get_or_create(
        email=admin_email,
        defaults={
            'username': admin_email,
            'full_name': 'System Administrator',
            'role': 'Super Admin',
            'is_staff': True,
            'is_superuser': True,
            'is_active': True,
            'is_email_verified': True,
        }
    )
    if created:
        admin_user.set_password('admin123')
        admin_user.save()
        print(f"✅ Created Super Admin: {admin_email} (Password: admin123)")
    else:
        print(f"ℹ️ Super Admin already exists.")

    # 4. Create Demo Dentist User
    dentist_email = 'dentist@demo.com'
    dentist_user, created = User.objects.get_or_create(
        email=dentist_email,
        defaults={
            'username': dentist_email,
            'full_name': 'Dr. Demo Dentist',
            'role': 'User',
            'dentist_category': 'General Dentist',
            'is_active': True,
            'is_email_verified': True,
            'mobile_phone_number': '0412345678',
        }
    )
    if created:
        dentist_user.set_password('dentist123')
        dentist_user.save()
        print(f"✅ Created Dentist User: {dentist_email} (Password: dentist123)")
    else:
        print(f"ℹ️ Dentist User already exists.")

    # 5. Create Demo Workspace (Tenant)
    workspace_schema = 'demo_clinic'
    workspace_tenant, created = Tenant.objects.get_or_create(
        schema_name=workspace_schema,
        defaults={
            'name': 'Smile demo Clinic',
            'subscription_status': 'active',
            'subscription_plan': 'professional',
        }
    )
    if created:
        print(f"✅ Created Workspace Tenant: {workspace_tenant.name}")
        # Setup default data (copies templates etc)
        setup_tenant_default_data(workspace_schema)
        print(f"   - Initialized default templates for {workspace_schema}")
    else:
        print(f"ℹ️ Workspace Tenant '{workspace_schema}' already exists.")

    # 6. Create Workspace Domain
    workspace_domain, created = Domain.objects.get_or_create(
        domain='demo.localhost',
        defaults={
            'tenant': workspace_tenant,
            'is_primary': True,
        }
    )
    if created:
        print(f"✅ Created Workspace Domain: {workspace_domain.domain}")
    else:
        print(f"ℹ️ Workspace Domain already exists.")

    # 7. Link Dentist to Workspace
    tenant_user, created = TenantUser.objects.get_or_create(
        user=dentist_user,
        tenant=workspace_tenant,
        defaults={
            'role': 'tenant_admin',
            'is_primary_admin': True,
        }
    )
    if created:
        print(f"✅ Linked Dentist to Workspace as Admin")
    else:
        print(f"ℹ️ Dentist link to Workspace already exists.")

    print("\n🎉 Seeding complete!")
    print(f"Public URL: http://localhost:5174 (Login with admin@smilescribe.ai / admin123)")
    print(f"Demo URL: http://demo.localhost:5174 (Login with dentist@demo.com / dentist123)")
    print("\nNote: Ensure your local /etc/hosts has 'demo.localhost' pointing to 127.0.0.1 if testing subdomains.")

if __name__ == "__main__":
    seed_database()
