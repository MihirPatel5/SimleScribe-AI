"""Utility functions for tenant management."""

import base64
import email.mime.multipart
import email.mime.text
import hashlib
import hmac
import logging
import os
import re
import secrets
import string
import subprocess  # nosec B404  # Required for database backup operations
import tempfile
from datetime import datetime
from typing import Optional

from authentication.utils import send_via_smtp_api
from core.models import NoteTemplate
from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.utils import timezone
from django_tenants.utils import get_public_schema_name, schema_context

from .models import Tenant

User = get_user_model()
logger = logging.getLogger(__name__)


def generate_random_password(length=12):
    """
    Generate a secure random password
    """
    characters = string.ascii_letters + string.digits + "!@#$%^&*"
    return "".join(secrets.choice(characters) for _ in range(length))


def generate_schema_name(subdomain: str) -> str:
    """
    Generate a valid PostgreSQL schema name from subdomain
    """
    # Replace hyphens with underscores, ensure it starts with a letter
    schema_name = subdomain.replace("-", "_").lower()

    # Ensure it starts with a letter
    if not schema_name[0].isalpha():
        schema_name = f"tenant_{schema_name}"

    # Limit length to 63 characters (PostgreSQL limit)
    if len(schema_name) > 63:
        schema_name = schema_name[:63]

    return schema_name


def decrypt_wp_password(packed_b64: str) -> str:
    """Decrypt WordPress AES-256-CBC + HMAC-SHA256 encrypted password.

    The payload format is: base64( IV || HMAC || CIPHERTEXT ) where:
    - IV: 16 bytes
    - HMAC: 32 bytes (HMAC-SHA256 over IV || CIPHERTEXT)
    - CIPHERTEXT: AES-256-CBC(encrypted password)
    The same shared secret is used for both AES key and HMAC key.
    """
    shared_secret = settings.WORDPRESS_SHARED_SECRET
    if not shared_secret:
        raise ValueError("WORDPRESS_SHARED_SECRET is not configured")

    try:
        data = base64.b64decode(packed_b64)
    except Exception as exc:  # pragma: no cover - defensive
        raise ValueError("Invalid base64 for encrypted password") from exc

    if len(data) <= 16 + 32:
        raise ValueError("Encrypted password payload is too short")

    iv = data[:16]
    mac = data[16:48]
    ciphertext = data[48:]

    key = hashlib.sha256(shared_secret.encode("utf-8")).digest()  # 32 bytes

    # Verify HMAC-SHA256(iv || ciphertext)
    mac_data = iv + ciphertext
    expected_mac = hmac.new(key, mac_data, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise ValueError("Invalid HMAC for encrypted password")

    # AES-256-CBC decryption
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv), backend=default_backend())
    decryptor = cipher.decryptor()
    padded_plain = decryptor.update(ciphertext) + decryptor.finalize()

    # Remove PKCS7 padding
    unpadder = padding.PKCS7(128).unpadder()
    plain_bytes = unpadder.update(padded_plain) + unpadder.finalize()

    return plain_bytes.decode("utf-8")


def create_tenant_admin_user(  # pylint: disable = too-many-arguments, too-many-positional-arguments
    email: str,  # pylint: disable=redefined-outer-name
    full_name: str,
    phone: str = "",
    raw_password: Optional[str] = None,
) -> User:
    """Create a tenant admin user in the current schema context.

    If ``raw_password`` is provided (e.g. from WordPress webhook), create an
    active tenant admin with that password and skip the password-setup token
    flow. Otherwise, fall back to the original behavior: create an inactive
    user with no password and generate a password setup token.
    """
    try:
        # Check if user already exists
        if User.objects.filter(email=email).exists():
            logger.warning("User with email %s already exists in current schema", email)
            return User.objects.get(email=email)

        if raw_password:
            # Create active user with provided password
            user = User.objects.create_user(
                email=email,
                username=email,  # Use email as username
                full_name=full_name,
                mobile_phone_number=phone,
                password=raw_password,
                role="Tenant Admin",
                is_active=True,
                is_email_verified=True,
                is_mobile_verified=False,
            )

        else:
            # Original behavior: no password + password-setup flow
            user = User.objects.create_user(
                email=email,
                username=email,  # Use email as username
                full_name=full_name,
                mobile_phone_number=phone,
                password=None,  # No password set initially
                role="Tenant Admin",
                is_active=False,  # Will be activated after password setup
                is_email_verified=False,
                is_mobile_verified=False,
            )

            # Generate password setup token for non-WordPress flows
            user.generate_password_setup_token()

        return user

    except Exception as e:
        logger.error("Error creating tenant admin user: %s", e, exc_info=True)
        raise


def setup_tenant_default_data(tenant_schema: str):
    """
    Set up default data for a new tenant
    """
    try:
        with schema_context(tenant_schema):
            # Copy global templates to tenant
            copy_global_templates_to_tenant()

            # Create default workplace preferences
            # This will be created when they create their first workplace

    except Exception as e:
        logger.error("Error setting up tenant default data: %s", e, exc_info=True)
        raise


def copy_global_templates_to_tenant():
    """
    Copy all global templates from public schema to current tenant schema
    """
    try:

        # Get global templates from public schema
        with schema_context(get_public_schema_name()):
            global_templates = NoteTemplate.objects.filter(
                scope="GLOBAL", is_global_template=True
            )

        # Create copies in current tenant schema
        tenant_templates = []
        for global_template in global_templates:
            # Create tenant copy with proper cross-schema reference
            tenant_template = NoteTemplate(
                template_name=global_template.template_name,
                icon=global_template.icon,
                procedure_type_trigger=global_template.procedure_type_trigger,
                tooth_identifier_trigger=global_template.tooth_identifier_trigger,
                surface_trigger=global_template.surface_trigger,
                finding_trigger=global_template.finding_trigger,
                complication_trigger=global_template.complication_trigger,
                gender_trigger=global_template.gender_trigger,
                patient_age_trigger=global_template.patient_age_trigger,
                trigger_keywords=global_template.trigger_keywords,
                generic_terms=global_template.generic_terms,
                on_screen_prompt=global_template.on_screen_prompt,
                template_content=global_template.template_content,
                # Template hierarchy fields
                scope="TENANT",
                is_global_template=False,
                parent_global_template_id=global_template.id,  # Cross-schema reference
                global_template_version=global_template.global_template_version,
                last_synced_at=timezone.now(),
                sync_status="synced",
                # Ownership (will be set when used)
                owner=None,
                workplace=None,
            )
            tenant_templates.append(tenant_template)

        # Bulk create tenant templates
        if tenant_templates:
            NoteTemplate.objects.bulk_create(tenant_templates)

    except Exception as e:  # pylint: disable = broad-exception-caught
        logger.error("Error copying global templates: %s", e, exc_info=True)
        # Don't raise - template copying failure shouldn't break tenant creation


def send_tenant_setup_email(user: User, tenant: Tenant, domain: str):
    """
    Send setup email to new tenant admin using SMTP.com API
    """
    try:
        # Use the token already generated and stored in user model
        setup_token = user.password_setup_token

        if not setup_token:
            logger.error("No setup token found for user: %s", user.email)
            return False

        # Setup URL with token - use http for development, https for production
        protocol = "http" if settings.DEBUG else "https"
        setup_url = f"{protocol}://{domain}/setup-password?token={setup_token}"

        # Email subject
        subject = f"Welcome to SmileScribe AI - Set up your {tenant.name} account"

        # HTML email content
        html_content = f"""
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
            <div style="background: white; padding: 40px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #0f766e; margin: 0; font-size: 28px;">SmileScribe AI</h1>
                    <p style="color: #64748b; margin: 5px 0 0 0;">Professional Dental Practice Management</p>
                </div>

                <h2 style="color: #1e293b; margin-bottom: 20px;">Welcome to Your New Organization!</h2>

                <p style="color: #475569; font-size: 16px; line-height: 1.6;">Your SmileScribe AI organization <strong>"{tenant.name}"</strong> has been successfully created and is ready for you to set up.</p>

                <div style="background: #f1f5f9; padding: 20px; border-radius: 8px; margin: 25px 0;">
                    <h3 style="color: #0f766e; margin: 0 0 15px 0; font-size: 18px;">🏥 Organization Details</h3>
                    <p style="margin: 5px 0; color: #475569;"><strong>Name:</strong> {tenant.name}</p>
                    <p style="margin: 5px 0; color: #475569;"><strong>URL:</strong> <a href="https://{domain}" style="color: #0f766e;">https://{domain}</a></p>
                    <p style="margin: 5px 0; color: #475569;"><strong>Login Email:</strong> {user.email}</p>
                </div>

                <div style="text-align: center; margin: 30px 0;">
                    <a href="{setup_url}" style="display: inline-block; background: #0f766e; color: white; padding: 15px 30px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">🔐 Create Your Password</a>
                </div>

                <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0;">
                    <h4 style="color: #92400e; margin: 0 0 10px 0;">⏰ Important Security Notes:</h4>
                    <ul style="color: #92400e; margin: 0; padding-left: 20px;">
                        <li>This setup link expires in 24 hours ({user.password_setup_expires})</li>
                        <li>This is attempt #{user.token_generation_count} of 3 maximum attempts</li>
                        <li>Keep this link secure and don't share it with anyone</li>
                        <li>Your account will remain inactive until password setup is complete</li>
                    </ul>
                </div>

                <div style="border-top: 1px solid #e2e8f0; padding-top: 20px; margin-top: 30px;">
                    <p style="color: #64748b; font-size: 14px; margin: 0;">📞 <strong>Need Help?</strong></p>
                    <p style="color: #64748b; font-size: 14px; margin: 5px 0;">If you have any questions or issues, please contact our support team at <a href="mailto:{settings.DEFAULT_FROM_EMAIL}" style="color: #0f766e;">{settings.DEFAULT_FROM_EMAIL}</a></p>
                </div>

                <div style="text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
                    <p style="color: #94a3b8; font-size: 12px; margin: 0;">Best regards,<br>The SmileScribe AI Team</p>
                    <p style="color: #cbd5e1; font-size: 11px; margin: 10px 0 0 0;">This is an automated message. Please do not reply to this email.</p>
                </div>
            </div>
        </div>
        """

        # Plain text version
        text_content = f"""
        Welcome to SmileScribe AI!

        Your organization "{tenant.name}" has been successfully created.

        Organization Details:
        - Name: {tenant.name}
        - URL: https://{domain}
        - Login Email: {user.email}

        SECURE PASSWORD SETUP:
        Click here to create your password: {setup_url}

        Important Notes:
        - This setup link expires in 24 hours ({user.password_setup_expires})
        - This is attempt #{user.token_generation_count} of 3 maximum attempts
        - Keep this link secure and don't share it

        Need Help?
        Contact our support team at {settings.DEFAULT_FROM_EMAIL}

        Best regards,
        SmileScribe AI Team

        ---
        This is an automated message. Please do not reply to this email.
        """

        # Create MIME message for SMTP.com
        msg = email.mime.multipart.MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.DEFAULT_FROM_EMAIL
        msg["To"] = user.email

        # Add both text and HTML parts
        text_part = email.mime.text.MIMEText(text_content, "plain", "utf-8")
        html_part = email.mime.text.MIMEText(html_content, "html", "utf-8")

        msg.attach(text_part)
        msg.attach(html_part)

        # SMTP.com MIME endpoint payload
        payload = {
            "channel": getattr(settings, "SMTP_CHANNEL", ""),
            "recipients": {"to": [{"name": user.full_name, "address": user.email}]},
            "originator": {
                "from": {
                    "name": "SmileScribe AI",
                    "address": settings.DEFAULT_FROM_EMAIL,
                }
            },
            "mime": msg.as_string(),
        }

        # Send via SMTP.com API
        result = send_via_smtp_api(payload)

        return result

    except Exception as e:  # pylint: disable = broad-exception-caught
        logger.error(
            "Error sending tenant setup email to %s: %s", user.email, e, exc_info=True
        )
        return False


def send_tenant_setup_email_with_token(
    user: User, tenant: Tenant, domain: str, token: str
):
    """
    Send setup email with specific token (for resends) using SMTP.com API
    """
    try:
        # Import SMTP.com function

        # Setup URL with provided token
        setup_url = f"https://{domain}/setup-password?token={token}"

        # Email subject based on attempt number
        if user.token_generation_count == 1:
            subject = f"Welcome to SmileScribe AI - Set up your {tenant.name} account"
            message_type = "Welcome! Your organization has been created."
        else:
            subject = f"SmileScribe AI - New setup link for your {tenant.name} account"
            message_type = f"Your previous setup link expired. Here's a new one (attempt #{user.token_generation_count} of 3):"

        # HTML email content for resend
        html_content = f"""
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
            <div style="background: white; padding: 40px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #0f766e; margin: 0; font-size: 28px;">SmileScribe AI</h1>
                    <p style="color: #64748b; margin: 5px 0 0 0;">Professional Dental Practice Management</p>
                </div>

                <h2 style="color: #1e293b; margin-bottom: 20px;">{message_type}</h2>

                <div style="background: #f1f5f9; padding: 20px; border-radius: 8px; margin: 25px 0;">
                    <h3 style="color: #0f766e; margin: 0 0 15px 0; font-size: 18px;">🏥 Organization Details</h3>
                    <p style="margin: 5px 0; color: #475569;"><strong>Name:</strong> {tenant.name}</p>
                    <p style="margin: 5px 0; color: #475569;"><strong>URL:</strong> <a href="https://{domain}" style="color: #0f766e;">https://{domain}</a></p>
                    <p style="margin: 5px 0; color: #475569;"><strong>Login Email:</strong> {user.email}</p>
                </div>

                <div style="text-align: center; margin: 30px 0;">
                    <a href="{setup_url}" style="display: inline-block; background: #0f766e; color: white; padding: 15px 30px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">🔐 Create Your Password</a>
                </div>

                <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0;">
                    <h4 style="color: #92400e; margin: 0 0 10px 0;">⏰ Setup Link Information:</h4>
                    <ul style="color: #92400e; margin: 0; padding-left: 20px;">
                        <li>This link expires in 24 hours ({user.password_setup_expires})</li>
                        <li>Attempt #{user.token_generation_count} of 3 maximum attempts</li>
                        <li>Keep this link secure and don't share it</li>
                    </ul>
                </div>

                <div style="border-top: 1px solid #e2e8f0; padding-top: 20px; margin-top: 30px;">
                    <p style="color: #64748b; font-size: 14px; margin: 0;">📞 <strong>Need Help?</strong></p>
                    <p style="color: #64748b; font-size: 14px; margin: 5px 0;">Contact our support team at <a href="mailto:{settings.DEFAULT_FROM_EMAIL}" style="color: #0f766e;">{settings.DEFAULT_FROM_EMAIL}</a></p>
                </div>

                <div style="text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
                    <p style="color: #94a3b8; font-size: 12px; margin: 0;">Best regards,<br>The SmileScribe AI Team</p>
                </div>
            </div>
        </div>
        """

        # Plain text version
        text_content = f"""
        {message_type}

        Organization: {tenant.name}
        URL: https://{domain}
        Email: {user.email}

        CREATE YOUR PASSWORD:
        {setup_url}

        This link expires in 24 hours ({user.password_setup_expires})
        Attempt #{user.token_generation_count} of 3 maximum attempts

        Need help? Contact {settings.DEFAULT_FROM_EMAIL}

        Best regards,
        SmileScribe AI Team
        """

        # Create MIME message for SMTP.com
        msg = email.mime.multipart.MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.DEFAULT_FROM_EMAIL
        msg["To"] = user.email

        # Add both text and HTML parts
        text_part = email.mime.text.MIMEText(text_content, "plain", "utf-8")
        html_part = email.mime.text.MIMEText(html_content, "html", "utf-8")

        msg.attach(text_part)
        msg.attach(html_part)

        # SMTP.com MIME endpoint payload
        payload = {
            "channel": getattr(settings, "SMTP_CHANNEL", ""),
            "recipients": {"to": [{"name": user.full_name, "address": user.email}]},
            "originator": {
                "from": {
                    "name": "SmileScribe AI",
                    "address": settings.DEFAULT_FROM_EMAIL,
                }
            },
            "mime": msg.as_string(),
        }

        # Send via SMTP.com API
        result = send_via_smtp_api(payload)

        return result

    except Exception as e:  # pylint: disable = broad-exception-caught
        logger.error(
            "Error sending setup email resend to %s: %s", user.email, e, exc_info=True
        )
        return False


def validate_subdomain(  # pylint: disable = too-many-return-statements
    subdomain: str,
) -> tuple[bool, str]:
    """
    Validate subdomain format and availability
    """

    # Check format
    if not re.match(r"^[a-z0-9-]+$", subdomain):
        return (
            False,
            "Subdomain must contain only lowercase letters, numbers, and hyphens",
        )

    if subdomain.startswith("-") or subdomain.endswith("-"):
        return False, "Subdomain cannot start or end with a hyphen"

    if len(subdomain) < 3:
        return False, "Subdomain must be at least 3 characters long"

    if len(subdomain) > 50:
        return False, "Subdomain must be less than 50 characters"

    # Check availability
    schema_name = generate_schema_name(subdomain)
    if Tenant.objects.filter(schema_name=schema_name).exists():
        return False, "This subdomain is already taken"

    # Reserved subdomains
    reserved = ["www", "api", "admin", "mail", "ftp", "blog", "support", "help", "docs"]
    if subdomain in reserved:
        return False, "This subdomain is reserved"

    return True, "Subdomain is available"


def get_tenant_from_request(request):
    """
    Get current tenant from request
    """
    try:

        schema_name = connection.schema_name

        if schema_name == get_public_schema_name():
            return None

        return Tenant.objects.get(schema_name=schema_name)

    except Tenant.DoesNotExist:
        return None


def switch_to_tenant_schema(tenant_or_schema):
    """
    Context manager to switch to tenant schema
    """
    if isinstance(tenant_or_schema, Tenant):
        schema_name = tenant_or_schema.schema_name
    else:
        schema_name = tenant_or_schema

    return schema_context(schema_name)


def create_tenant_database_backup(tenant: Tenant, backup_path: str = None):
    """
    Create a backup of tenant schema (PostgreSQL specific)
    """

    try:
        db_settings = settings.DATABASES["default"]

        if not backup_path:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            # Use system temp directory instead of hardcoded /tmp/ for security
            temp_dir = tempfile.gettempdir()
            backup_path = os.path.join(
                temp_dir, f"tenant_{tenant.schema_name}_{timestamp}.sql"
            )

        # Create pg_dump command for specific schema
        cmd = [
            "pg_dump",
            f"--host={db_settings['HOST']}",
            f"--port={db_settings['PORT']}",
            f"--username={db_settings['USER']}",
            f"--dbname={db_settings['NAME']}",
            f"--schema={tenant.schema_name}",
            "--no-password",
            "--clean",
            "--if-exists",
            "--create",
        ]

        # Set password via environment variable
        env = os.environ.copy()
        env["PGPASSWORD"] = db_settings["PASSWORD"]

        # Run backup
        with open(backup_path, "w", encoding="utf-8") as backup_file:
            subprocess.run(
                cmd, stdout=backup_file, stderr=subprocess.PIPE, env=env, check=True
            )  # nosec B603  # Database backup - trusted command

        return backup_path

    except subprocess.CalledProcessError as e:
        logger.error(
            "Backup failed for tenant %s: %s",
            tenant.name,
            e.stderr.decode(),
            exc_info=True,
        )
        raise
    except Exception as e:
        logger.error("Error creating tenant backup: %s", e, exc_info=True)
        raise
