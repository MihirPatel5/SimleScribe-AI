"""
Management command to list all tenants
"""

from django.core.management.base import BaseCommand
from tenants.models import Tenant


class Command(BaseCommand):
    help = "List all tenants"

    def add_arguments(self, parser):
        parser.add_argument(
            "--detailed", action="store_true", help="Show detailed information"
        )
        parser.add_argument(
            "--active-only", action="store_true", help="Show only active tenants"
        )

    def handle(self, *args, **options):
        detailed = options["detailed"]
        active_only = options["active_only"]

        queryset = Tenant.objects.all()
        if active_only:
            queryset = queryset.filter(is_active=True)

        tenants = queryset.order_by("created_at")

        if not tenants:
            self.stdout.write("No tenants found")
            return

        self.stdout.write(f"Found {tenants.count()} tenant(s):")
        self.stdout.write("-" * 80)

        for tenant in tenants:
            status = "Active" if tenant.is_active else "Inactive"
            primary_domain = tenant.primary_domain
            domain_url = (
                f"https://{primary_domain.domain}" if primary_domain else "No domain"
            )

            self.stdout.write(f"ID: {tenant.id}")
            self.stdout.write(f"Name: {tenant.name}")
            self.stdout.write(f"Schema: {tenant.schema_name}")
            self.stdout.write(f"Status: {status}")
            self.stdout.write(f"Subscription: {tenant.subscription_status}")
            self.stdout.write(f"URL: {domain_url}")

            if detailed:
                self.stdout.write(f"Plan: {tenant.subscription_plan}")
                self.stdout.write(f"WP User ID: {tenant.wp_user_id}")
                self.stdout.write(f"WP Subscription ID: {tenant.wp_subscription_id}")
                self.stdout.write(f"Created: {tenant.created_at}")

                # Show admin users
                admin_users = tenant.user_memberships.filter(
                    role="tenant_admin"
                ).select_related("user")

                if admin_users:
                    self.stdout.write("Admin Users:")
                    for tenant_user in admin_users:
                        primary = " (Primary)" if tenant_user.is_primary_admin else ""
                        self.stdout.write(f"  - {tenant_user.user.email}{primary}")

            self.stdout.write("-" * 40)
