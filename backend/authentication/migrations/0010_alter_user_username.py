from django.db import migrations


def populate_username_from_email(apps, schema_editor):
    User = apps.get_model("authentication", "User")
    # Use a set for efficient checking of existing usernames
    existing_usernames = set(
        User.objects.exclude(username=None).values_list("username", flat=True)
    )

    for user in User.objects.filter(username__isnull=True):
        # Create a base username from the email, ensuring it's lowercase
        base_username = (user.email or f"user_{user.id}").lower()
        username = base_username
        counter = 1

        # Ensure the generated username is unique
        while username in existing_usernames:
            username = f"{base_username}_{counter}"
            counter += 1

        user.username = username
        user.save(update_fields=["username"])
        # Add the new username to the set to avoid conflicts within this loop
        existing_usernames.add(username)


class Migration(migrations.Migration):

    dependencies = [
        ("authentication", "0009_user_username"),
    ]

    operations = [
        migrations.RunPython(
            populate_username_from_email, reverse_code=migrations.RunPython.noop
        ),
    ]
