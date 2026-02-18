# Generated migration for adding AHPRA registration number field

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("tenants", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="tenant",
            name="ahpra_registration_number",
            field=models.CharField(
                blank=True,
                help_text="Australian Health Practitioner Regulation Agency registration number",
                max_length=50,
                null=True,
                verbose_name="AHPRA Registration Number",
            ),
        ),
    ]
