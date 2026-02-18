"""
Management command to create a tenant manually
"""

from django.core.management.base import BaseCommand, CommandError
from tenants.models import Domain, Tenant, TenantUser
from tenants.utils import create_tenant_admin_user, setup_tenant_default_data


class Command(BaseCommand):
    help = "Create a new tenant with admin user"

    def add_arguments(self, parser):
        parser.add_argument("--name", type=str, required=True, help="Organization name")
        parser.add_argument("--subdomain", type=str, required=True, help="Subdomain")
        parser.add_argument(
            "--admin-email", type=str, required=True, help="Admin user email"
        )
        parser.add_argument(
            "--admin-name", type=str, required=True, help="Admin user full name"
        )
        parser.add_argument(
            "--admin-phone", type=str, default="", help="Admin user phone"
        )
        parser.add_argument(
            "--plan", type=str, default="basic", help="Subscription plan"
        )
        parser.add_argument(
            "--dry-run", action="store_true", help="Preview without creating"
        )

    def handle(self, *args, **options):  # pylint: disable = too-many-locals
        name = options["name"]
        subdomain = options["subdomain"]
        admin_email = options["admin_email"]
        admin_name = options["admin_name"]
        admin_phone = options["admin_phone"]
        plan = options["plan"]
        dry_run = options["dry_run"]

        # Validate inputs
        schema_name = subdomain.replace("-", "_")

        if dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN - Would create tenant:"))
            self.stdout.write(f"  Organization: {name}")
            self.stdout.write(f"  Schema: {schema_name}")
            self.stdout.write(f"  Domain: {subdomain}.dentalnote.ai")
            self.stdout.write(f"  Admin: {admin_name} <{admin_email}>")
            self.stdout.write(f"  Plan: {plan}")
            return

        try:
            # Check if tenant already exists
            if Tenant.objects.filter(schema_name=schema_name).exists():
                raise CommandError(f"Tenant with schema '{schema_name}' already exists")

            # Create tenant
            tenant = Tenant.objects.create(
                schema_name=schema_name,
                name=name,
                subscription_plan=plan,
                subscription_status="active",
            )

            # Create domain
            domain = Domain.objects.create(
                domain=f"{subdomain}.dentalnote.ai", tenant=tenant, is_primary=True
            )

            self.stdout.write(f"Created tenant: {tenant.name} ({tenant.schema_name})")
            self.stdout.write(f"Created domain: {domain.domain}")

            # Create admin user in PUBLIC schema (not tenant schema)
            admin_user = (
                create_tenant_admin_user(  # pylint: disable = unexpected-keyword-arg
                    email=admin_email,
                    full_name=admin_name,
                    wp_user_id=0,
                    phone=admin_phone,
                )
            )

            # Create tenant user relationship
            tenant_user = TenantUser.objects.create(  # pylint: disable=unused-variable
                user=admin_user,
                tenant=tenant,
                role="tenant_admin",
                is_primary_admin=True,
            )

            self.stdout.write(f"Created admin user: {admin_user.email}")

            # Setup default data
            setup_tenant_default_data(tenant.schema_name)
            self.stdout.write("Set up default tenant data")

            self.stdout.write(
                self.style.SUCCESS(
                    f"Successfully created tenant '{name}' with admin user '{admin_email}'"
                )
            )
            self.stdout.write(f"Login URL: https://{domain.domain}/login/")

        except Exception as e:
            raise CommandError(  # pylint: disable = raise-missing-from
                f"Error creating tenant: {str(e)}"
            )  # pylint: disable = raise-missing-from
