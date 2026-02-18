"""Management command to create a superuser non-interactively."""

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    """Creates a superuser non-interactively, with placeholder data for custom fields."""

    help = "Creates a superuser non-interactively."

    def handle(self, *args, **options):
        User = get_user_model()  # pylint: disable=invalid-name
        username = "admin"
        password = "admin"  # nosec B105  # Development command only
        email = "admin@example.com"
        full_name = "Admin User"
        mobile_phone_number = "0000000000"  # Placeholder

        if not User.objects.filter(username=username).exists():
            self.stdout.write(f"Creating account for {username}")
            User.objects.create_superuser(
                username=username,
                password=password,
                email=email,
                full_name=full_name,
                mobile_phone_number=mobile_phone_number,
                is_superuser=True,
                is_staff=True,
                is_active=True,
            )
            success_message = self.style.SUCCESS("Superuser created successfully.")
            self.stdout.write(success_message)
        else:
            warning_message = self.style.WARNING("Superuser already exists.")
            self.stdout.write(warning_message)
