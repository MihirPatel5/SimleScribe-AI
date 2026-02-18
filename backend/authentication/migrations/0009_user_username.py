import django.contrib.auth.validators
from django.db import migrations, models


def add_username_if_missing(apps, schema_editor):
    User = apps.get_model("authentication", "User")
    table = User._meta.db_table  # usually "authentication_user"

    # Inspect current columns on the table
    with schema_editor.connection.cursor() as cursor:
        columns = [
            col.name
            for col in schema_editor.connection.introspection.get_table_description(
                cursor,
                table,
            )
        ]

    # If the "username" column already exists, do nothing
    if "username" in columns:
        return

    # Otherwise, add it safely
    schema_editor.add_field(
        User,
        models.CharField(
            max_length=150,
            unique=True,
            null=True,
            blank=True,
            verbose_name="username",
            validators=[django.contrib.auth.validators.UnicodeUsernameValidator()],
            help_text=(
                "Required. 150 characters or fewer. "
                "Letters, digits and @/./+/-/_ only."
            ),
            error_messages={
                "unique": "A user with that username already exists.",
            },
        ),
    )


class Migration(migrations.Migration):

    dependencies = [("authentication", "0008_alter_user_mobile_phone_number")]

    operations = [
        migrations.RunPython(
            add_username_if_missing,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
