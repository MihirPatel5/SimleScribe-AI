import base64  # pylint: disable = too-many-lines
import email.encoders
import email.mime.base
import email.mime.multipart
import email.mime.text
import logging
import re
import secrets
import string
from threading import Thread

import requests
from django.conf import settings
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from twilio.base.exceptions import TwilioRestException
from twilio.rest import Client

logger = logging.getLogger(__name__)


def generate_otp(length=6):
    """Generate a random OTP (One-Time Password)."""
    # For development/testing purposes, use a static OTP if specified or in DEBUG mode
    if settings.DEBUG:
        return "123456"

    # Define the character set for the OTP (digits only)
    characters = string.digits
    # Generate a cryptographically secure random OTP
    otp = "".join(secrets.choice(characters) for _ in range(length))
    return otp


def validate_otp_input(otp_str):
    """
    Validate OTP format and sanitize input.
    Returns (is_valid, cleaned_otp, error_message)
    """
    if not otp_str:
        return False, None, "OTP is required"

    # Remove all whitespace and zero-width characters (e.g. U+200B)
    cleaned = re.sub(r"[\s\u200b\u200c\u200d\ufeff]", "", str(otp_str))

    # Validate format and length (must be exactly 6 digits)
    if not re.match(r"^\d{6}$", cleaned):
        return False, None, "OTP must be exactly 6 digits and contain only numbers"

    return True, cleaned, None


def send_sms_otp(phone_number, otp):
    """Send OTP via SMS using Twilio with proper error handling."""
    account_sid = settings.TWILIO_ACCOUNT_SID
    auth_token = settings.TWILIO_AUTH_TOKEN
    twilio_phone = settings.TWILIO_PHONE_NUMBER

    if not all([account_sid, auth_token, twilio_phone]):
        logger.warning(
            "Twilio credentials not configured. OTP [%s] would have been sent to %s",
            otp,
            phone_number,
        )
        if settings.DEBUG:
            print(f"\n[DEV MODE] SMS OTP for {phone_number}: {otp}\n")
            return "mock_sid_for_debug"
        raise ValueError("SMS service not configured. Please contact support.")

    try:
        client = Client(account_sid, auth_token)
        message = client.messages.create(
            body=f"Enter {otp} to verify your SmileScribeAI access.",
            from_=twilio_phone,
            to=phone_number,
        )
        logger.info("SMS sent: %s, SID: %s", phone_number[-4:], message.sid)
        return message.sid

    except TwilioRestException as e:
        logger.error("Twilio failed: %s, code: %s", phone_number[-4:], e.code)

        # Provide user-friendly error messages based on error code
        if e.code == 21211:
            raise ValueError("Invalid phone number format. Please check and try again.")
        if e.code == 21608:
            raise ValueError("This phone number cannot receive SMS messages.")
        if e.code in [20003, 20005]:  # Authentication errors
            logger.critical("Twilio authentication failed")
            raise ValueError(
                "SMS service temporarily unavailable. Please contact support."
            )
        raise ValueError("Failed to send SMS. Please try again or contact support.")

    except Exception as e:
        logger.critical("Unexpected SMS error: %s", e)
        raise ValueError("SMS service error. Please contact support.")


SMTP_API_URL = "https://api.smtp.com/v4/messages/mime"
AUTH_HEADER = {
    "Authorization": f"Bearer {settings.SMTP_API_KEY}",
}


def send_via_smtp_api(  # pylint: disable = too-many-branches
    data: dict,
):  # pylint: disable = too-many-locals, too-many-statements
    headers = {
        **AUTH_HEADER,
        "Accept": "application/json",
        "Content-Type": "application/json",
    }

    try:
        channel = data.get("channel")
        subject = data.get("subject")

        # Handle different formats
        if "mime" in data:
            # MIME format
            originator = data.get("originator", {}).get("from", {})
            from_addr = originator.get("address")
            recipients = data.get("recipients", {})
            to_list = ",".join([t.get("address", "") for t in recipients.get("to", [])])
        elif "sender" in data:
            # Simple format
            from_addr = data.get("sender", {}).get("email")
            recipients = data.get("recipients", [])
            if isinstance(recipients, list):
                to_list = ",".join([r.get("email", "") for r in recipients])
            else:
                to_list = ",".join(
                    [t.get("address", "") for t in recipients.get("to", [])]
                )
        elif "content" in data:
            # v4 format
            content = data.get("content", {})
            subject = content.get("subject")
            from_info = content.get("from", {})
            from_addr = from_info.get("email")
            to_list = ",".join(
                [
                    r.get("address", {}).get("email", "")
                    for r in data.get("recipients", [])
                ]
            )
        else:
            # v3 format
            originator = (data.get("originator") or {}).get("from", {})
            from_addr = originator.get("address")
            recipients = data.get("recipients", {})
            if isinstance(recipients, dict):
                to_list = ",".join(
                    [t.get("address", "") for t in recipients.get("to", [])]
                )
            else:
                to_list = ",".join([r.get("email", "") for r in recipients])

        attachments = data.get("attachments", [])
        num_attachments = len(attachments) if attachments else 0

        logger.info(
            "SMTP.com send attempt | channel=%s from=%s to=%s subject=%s attachments=%d",
            channel,
            from_addr,
            to_list,
            subject,
            num_attachments,
        )

    except Exception as e:  # pylint: disable = broad-exception-caught
        logger.warning("Error in send_via_smtp_api: %s", e, exc_info=True)

    try:
        resp = requests.post(SMTP_API_URL, json=data, headers=headers, timeout=30)
    except requests.exceptions.ReadTimeout as exc:
        logger.error("SMTP API request timed out after 30 seconds")
        raise Exception(  # pylint: disable=broad-exception-raised
            "Email service temporarily unavailable. Please try again later."
        ) from exc
    except requests.exceptions.ConnectionError as exc:
        logger.error("Failed to connect to SMTP API")
        raise Exception(  # pylint: disable=broad-exception-raised
            "Email service connection failed. Please check your internet connection."
        ) from exc
    except requests.exceptions.RequestException as e:
        logger.error("SMTP API request failed: %s", str(e))
        raise Exception(  # pylint: disable=broad-exception-raised
            "Email service error. Please try again later."
        ) from e  # pylint: disable=broad-exception-raised
    body_text = None
    try:
        body_text = resp.text
    except Exception:  # pylint: disable = broad-exception-caught
        body_text = "<no text>"

    logger.info("SMTP.com response | status=%s body=%s", resp.status_code, body_text)

    try:
        resp.raise_for_status()
    except requests.HTTPError as e:
        # Include body in error logs for easier diagnostics
        logger.error(
            "SMTP.com send failed | status=%s body=%s headers=%s",
            resp.status_code,
            body_text,
            dict(resp.headers),
        )
        # Log the full request payload for debugging (without sensitive data)
        safe_data = data.copy()
        if "attachments" in safe_data:
            safe_data["attachments"] = f"[{len(safe_data['attachments'])} attachments]"
        logger.error("Failed request payload | %s", safe_data)
        raise e

    try:
        json_body = resp.json()
        # Common field: message id(s) for tracing in dashboard
        message_id = json_body.get("id") or json_body.get("message_id") or json_body
        logger.info("SMTP.com send success | message_id=%s to=%s", message_id, to_list)

        # Log delivery info if available
        if isinstance(json_body, dict):
            delivery_status = json_body.get("delivery_status") or json_body.get(
                "status"
            )
            if delivery_status:
                logger.info("Delivery status | %s", delivery_status)

        return json_body
    except ValueError:
        # Non-JSON successful response
        logger.info("SMTP.com send success (non-JSON) | status=%s", resp.status_code)
        return {"status": resp.status_code, "text": body_text}


def send_custom_email(to_email: str, otp: str):
    html_content = f"<div style='font-family:sans-serif;max-width:500px;margin:auto;'><h2 style='color:#0d9488;'>SmileScribeAI</h2><p>Your verification code is:</p><div style='font-size:2em;font-weight:bold;background:#f1f5f9;padding:16px;margin:16px 0;color:#0d9488;border-radius:8px;text-align:center;'>{otp}</div><p>This code will expire in 10 minutes.</p><p style='margin-top:32px;'>Best regards,<br>SmileScribeAI Team</p></div>"
    text_content = f"Your verification code is: {otp}\n\nThis code will expire in 10 minutes.\n\nBest regards,\nSmileScribeAI Team"

    # Create MIME message for SMTP.com MIME endpoint

    # Create multipart message with proper structure
    msg = email.mime.multipart.MIMEMultipart("mixed")
    msg["From"] = (
        f"SmileScribeAI <{getattr(settings, 'DEFAULT_FROM_EMAIL', settings.EMAIL_HOST_USER)}>"
    )
    msg["To"] = f"User <{to_email}>"
    msg["Subject"] = "SmileScribeAI - Verification Code"

    # Create alternative part for text/html content
    alternative_part = email.mime.multipart.MIMEMultipart("alternative")

    # Add text part
    text_part = email.mime.text.MIMEText(text_content, "plain")
    alternative_part.attach(text_part)

    # Add HTML part
    html_part = email.mime.text.MIMEText(html_content, "html")
    alternative_part.attach(html_part)

    # Attach the alternative part to main message
    msg.attach(alternative_part)

    # SMTP.com MIME endpoint format
    payload = {
        "channel": getattr(settings, "SMTP_CHANNEL", ""),
        "recipients": {"to": [{"name": "User", "address": to_email}]},
        "originator": {
            "from": {
                "name": "SmileScribeAI",
                "address": getattr(
                    settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                ),
            }
        },
        "mime": msg.as_string(),
    }

    # Send email in background to avoid blocking the request
    thread = Thread(target=send_via_smtp_api, args=(payload,))
    thread.daemon = True
    thread.start()

    return True


def send_forgot_password_email(to_email: str, reset_url: str):
    text_content = (
        f"Hello,\n\n"
        f"We received a request to reset your SmileScribeAI account password.\n"
        f"Please use the following reset URL to proceed:\n\n"
        f"Reset URL: {reset_url}\n\n"
        f"If you did not request this, you can safely ignore this email.\n\n"
        f"Best regards,\nSmileScribeAI Team"
    )

    html_content = (
        f"<div style='font-family:sans-serif;max-width:500px;margin:auto;'>"
        f"<h2 style='color:#0d9488;'>SmileScribeAI Password Reset</h2>"
        f"<p>Hello,</p>"
        f"<p>We received a request to reset your SmileScribeAI account password.</p>"
        f"<p>Please use the following reset URL to proceed:</p>"
        f"<div style='font-size:1.5em;font-weight:bold;background:#f1f5f9;padding:16px 0;margin:16px 0;color:#0d9488;border-radius:8px;text-align:center;'>{reset_url}</div>"
        f"<div style='text-align:center;margin:24px 0;'><a href='{reset_url}' style='display:inline-block;background:#0d9488;color:#fff;font-weight:bold;padding:12px 32px;border-radius:6px;text-decoration:none;font-size:1.1em;'>Reset Password</a></div>"
        f"<p>If you did not request this, you can safely ignore this email.</p>"
        f"<p style='margin-top:32px;'>Best regards,<br>SmileScribeAI Team</p>"
        f"</div>"
    )

    # Create multipart message with proper structure
    msg = email.mime.multipart.MIMEMultipart("mixed")
    msg["From"] = (
        f"SmileScribeAI <{getattr(settings, 'DEFAULT_FROM_EMAIL', settings.EMAIL_HOST_USER)}>"
    )
    msg["To"] = f"User <{to_email}>"
    msg["Subject"] = "SmileScribeAI - Password Reset Instructions"

    # Create alternative part for text/html content
    alternative_part = email.mime.multipart.MIMEMultipart("alternative")

    # Add text part
    text_part = email.mime.text.MIMEText(text_content, "plain")
    alternative_part.attach(text_part)

    # Add HTML part
    html_part = email.mime.text.MIMEText(html_content, "html")
    alternative_part.attach(html_part)

    # Attach the alternative part to main message
    msg.attach(alternative_part)

    # SMTP.com MIME endpoint format
    payload = {
        "channel": getattr(settings, "SMTP_CHANNEL", ""),
        "recipients": {"to": [{"name": "User", "address": to_email}]},
        "originator": {
            "from": {
                "name": "SmileScribeAI",
                "address": getattr(
                    settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                ),
            }
        },
        "mime": msg.as_string(),
    }
    return send_via_smtp_api(payload)


def send_Post_Instruction_email(
    to_email: str, workplace_name: str, patient_name: str, download_link: str = None
):
    """Sends post-operative instructions email with PDF attachment."""

    # Handle case where no download link is provided (email-only actions)
    if download_link:
        link_text = f"Please find your treatment summary and post-operative instructions by clicking the link below:\n{download_link}"
        link_text_html = "Please find your treatment summary and post-operative instructions by clicking the link below:"
        download_button_html = f'<div style="text-align:center; margin:24px 0;"><a href="{download_link}" style="display:inline-block; background:#0d9488; color:#ffffff; font-weight:600; padding:12px 24px; border-radius:6px; text-decoration:none;">Download Instructions</a></div>'
    else:
        link_text = "Your treatment summary and post-operative instructions have been prepared and sent to you."
        link_text_html = "Your treatment summary and post-operative instructions have been prepared and sent to you."
        download_button_html = ""

    text_content = f"""Dear {patient_name},

{link_text}

Thank you,
The team at {workplace_name}"""
    html_content = f"""
<!doctype html>
<html lang=\"en\" xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:v=\"urn:schemas-microsoft-com:vml\" xmlns:o=\"urn:schemas-microsoft-com:office:office\">
  <head>
    <meta charset=\"utf-8\">
    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">
    <meta http-equiv=\"x-ua-compatible\" content=\"ie=edge\">
    <title>Post-Operative Instructions</title>
    <meta name=\"color-scheme\" content=\"light dark\">
    <meta name=\"supported-color-schemes\" content=\"light dark\">
    <!--[if mso]>
      <style type=\"text/css\">
        body, table, td, a {{ font-family: Arial, sans-serif !important; }}
      </style>
    <![endif]-->
    <style>
      /* CSS Reset (safe subset for emails) */
      body {{ margin:0; padding:0; background-color:#f6f7f9; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }}
      table {{ border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }}
      img {{ border:0; height:auto; line-height:100%; outline:none; text-decoration:none; }}
      a {{ text-decoration:none; }}
      /* Dark mode adjustments */
      @media (prefers-color-scheme: dark) {{
        body {{ background-color:#0b0e11 !important; }}
      }}
      /* Mobile */
      @media only screen and (max-width: 600px) {{
        .container {{ width:100% !important; padding:0 16px !important; }}
        .content {{ padding:20px !important; }}
        .btn a {{ display:block !important; width:100% !important; }}
      }}
    </style>
  </head>
  <body style=\"background-color:#f6f7f9;\">
    <center role=\"article\" aria-roledescription=\"email\" lang=\"en\" style=\"width:100%; background:#f6f7f9;\">
      <!-- Full-width wrapper -->
      <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\" style=\"background:#f6f7f9;\">
        <tr>
          <td align=\"center\" style=\"padding:24px 12px;\">
            <!-- 600px container -->
            <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" width=\"600\" class=\"container\" style=\"width:600px; max-width:100%; background:#ffffff; border-radius:10px; box-shadow:0 1px 2px rgba(16,24,40,0.04), 0 1px 1px rgba(16,24,40,0.02); overflow:hidden;\">
              <!-- Header -->
              <tr>
                <td style=\"background:#0d9488; padding:16px 24px; color:#ffffff; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:18px; font-weight:600;\">
                  {workplace_name}
                </td>
              </tr>
              <!-- Content -->
              <tr>
                <td class=\"content\" style=\"padding:28px; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; color:#0f172a; line-height:1.6; font-size:16px;\">
                  <p style=\"margin:0 0 16px;\">Dear {patient_name},</p>
                  <p style=\"margin:0 0 16px;\">{link_text_html}</p>
                  {download_button_html}
                  <p style=\"margin:24px 0 0;\">Thank you,<br/>The team at {workplace_name}</p>
                </td>
              </tr>
              <!-- Footer -->
              <tr>
                <td style=\"padding:16px 24px; background:#f8fafc; color:#475569; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:12px; text-align:center;\">
                  This is a transactional email sent from {workplace_name}.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </center>
  </body>
</html>
"""

    # Create multipart message with proper structure
    msg = email.mime.multipart.MIMEMultipart("mixed")
    msg["From"] = (
        f"{workplace_name} <{getattr(settings, 'DEFAULT_FROM_EMAIL', settings.EMAIL_HOST_USER)}>"
    )
    msg["To"] = f"{patient_name or 'Patient'} <{to_email}>"
    msg["Subject"] = f"Clinical Note from {workplace_name}"

    # Create alternative part for text/html content
    alternative_part = email.mime.multipart.MIMEMultipart("alternative")

    # Add text part
    text_part = email.mime.text.MIMEText(text_content, "plain")
    alternative_part.attach(text_part)

    # Add HTML part
    html_part = email.mime.text.MIMEText(html_content, "html")
    alternative_part.attach(html_part)

    # Attach the alternative part to main message
    msg.attach(alternative_part)

    # SMTP.com MIME endpoint format
    payload = {
        "channel": getattr(settings, "SMTP_CHANNEL", ""),
        "recipients": {
            "to": [{"name": patient_name or "Patient", "address": to_email}]
        },
        "originator": {
            "from": {
                "name": workplace_name,
                "address": getattr(
                    settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                ),
            }
        },
        "mime": msg.as_string(),
    }

    return send_via_smtp_api(payload)


def generate_workplace_confirmation_token(workplace_id: int, email_address: str) -> str:
    """Generate a secure token for workplace email confirmation."""
    signer = TimestampSigner()
    value = f"{workplace_id}:{email_address}"
    return signer.sign(value)


def verify_workplace_confirmation_token(token: str, max_age: int = 86400) -> tuple:
    """
    Verify workplace confirmation token.

    Args:
        token: The signed token to verify
        max_age: Maximum age in seconds (default: 24 hours)

    Returns:
        tuple: (workplace_id, email_address) if valid, (None, None) if invalid
    """
    signer = TimestampSigner()
    try:
        value = signer.unsign(token, max_age=max_age)
        workplace_id, email_address = value.split(":", 1)
        return int(workplace_id), email_address
    except (BadSignature, SignatureExpired, ValueError):
        return None, None


def send_workplace_confirmation_email(
    workplace_name: str, notification_email: str, confirmation_url: str
):
    """Send workplace confirmation email with secure token."""

    # Text version of the email
    text_content = f"""Dear {workplace_name} Team,

We invite you to confirm this email address to securely link your practice with Dr. Denver Maloney's clinical note-writing application, SmileScribe.AI.

This address has been selected as the official notification point for your workplace. Upon confirmation, all clinical notes generated by Dr. Denver Maloney via this secure platform will be delivered here in PDF format.

This streamlined process allows you to effortlessly save the notes to patient files, ensuring full compliance with AHPRA's clinical record-keeping requirements.

To verify that you are the appropriate recipient, please click the button below:

{confirmation_url}

If you have any questions or believe this email was sent in error, please contact us at denver@richview.com.au

Best regards,

Dr Denver Maloney, BDS
www.dentalnote.ai

If you did not request this, or if you believe this was sent in error, please disregard this email.

© 2025 SmileScribe.AI. All rights reserved."""

    # HTML version using the client's approved template
    html_content = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        /* Email client compatibility styles */
        body {{
            margin: 0;
            padding: 0;
            background-color: #ffffff;
            font-family: 'Segoe UI', Arial, sans-serif;
        }}
        .email-wrapper {{
            width: 100%;
            background-color: #ffffff;
            padding: 40px 20px;
        }}
        .email-container {{
            max-width: 600px;
            margin: 0 auto;
            background-color: #ffffff;
        }}
        .email-content {{
            padding: 0 20px;
            color: #000000;
            font-size: 16px;
            line-height: 1.6;
        }}
        .email-content p {{
            margin: 0 0 16px 0;
        }}
        .button-container {{
            text-align: center;
            padding: 24px 0;
        }}
        .button {{
            background-color: #0d9488;
            color: #ffffff !important;
            padding: 14px 28px;
            text-decoration: none;
            border-radius: 6px;
            font-size: 16px;
            font-weight: 600;
            display: inline-block;
            border: 2px solid #ffffff;
        }}
        .contact-link {{
            color: #0d9488;
            text-decoration: underline;
        }}
        .signature {{
            margin-top: 24px;
        }}
        .website-link {{
            color: #0d9488;
            text-decoration: underline;
        }}
        .footer {{
            background-color: #f3f4f6;
            padding: 20px;
            margin-top: 32px;
            border-radius: 6px;
        }}
        .footer p {{
            margin: 0;
            padding: 4px 0;
            font-size: 12px;
            color: #6b7280;
            text-align: center;
        }}
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-container">
            <div class="email-content">
                <p>Dear {workplace_name} Team,</p>

                <p>We invite you to confirm this email address to securely link your practice with Dr. Denver Maloney's clinical note-writing application, SmileScribe.AI.</p>

                <p>This address has been selected as the official notification point for your workplace. Upon confirmation, all clinical notes generated by Dr. Denver Maloney via this secure platform will be delivered here in PDF format.</p>

                <p>This streamlined process allows you to effortlessly save the notes to patient files, ensuring full compliance with AHPRA's clinical record-keeping requirements.</p>

                <p>To verify that you are the appropriate recipient, please click the button below:</p>
            </div>

            <div class="button-container">
                <a href="{confirmation_url}" class="button">Confirm Email Address</a>
            </div>

            <div class="email-content">
                <p>If you have any questions or believe this email was sent in error, please contact us at <a href="mailto:denver@richview.com.au" class="contact-link">denver@richview.com.au</a></p>

                <div class="signature">
                    <p>Best regards,<br>
                    Dr Denver Maloney, BDS<br>
                    <a href="https://www.dentalnote.ai" class="website-link">www.dentalnote.ai</a></p>
                </div>
            </div>

            <div class="footer">
                <p>If you did not request this, or if you believe this was sent in error, please disregard this email.</p>
                <p>&copy; 2025 SmileScribe.AI. All rights reserved.</p>
            </div>
        </div>
    </div>
</body>
</html>"""

    # Create multipart message with proper structure
    msg = email.mime.multipart.MIMEMultipart("mixed")
    msg["From"] = (
        f"SmileScribe.AI <{getattr(settings, 'DEFAULT_FROM_EMAIL', settings.EMAIL_HOST_USER)}>"
    )
    msg["To"] = f"{workplace_name} <{notification_email}>"
    msg["Subject"] = "Confirm Your Email for SmileScribe.AI Integration"

    # Create alternative part for text/html content
    alternative_part = email.mime.multipart.MIMEMultipart("alternative")

    # Add text part
    text_part = email.mime.text.MIMEText(text_content, "plain")
    alternative_part.attach(text_part)

    # Add HTML part
    html_part = email.mime.text.MIMEText(html_content, "html")
    alternative_part.attach(html_part)

    # Attach the alternative part to main message
    msg.attach(alternative_part)

    # SMTP.com MIME endpoint format
    payload = {
        "channel": getattr(settings, "SMTP_CHANNEL", ""),
        "recipients": {"to": [{"name": workplace_name, "address": notification_email}]},
        "originator": {
            "from": {
                "name": "SmileScribe.AI",
                "address": getattr(
                    settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                ),
            }
        },
        "mime": msg.as_string(),
    }

    try:
        result = send_via_smtp_api(payload)
        logger.info(
            "Workplace confirmation email sent successfully to %s for workplace: %s",
            notification_email,
            workplace_name,
        )
        return result
    except Exception as e:  # pylint: disable=broad-except
        logger.error(
            "Failed to send workplace confirmation email to %s for workplace %s: %s",
            notification_email,
            workplace_name,
            str(e),
        )
        # Don't raise - workplace creation should succeed even if email fails
        return None


def send_receptionist_notification_email(  # pylint: disable=too-many-arguments, too-many-positional-arguments, too-many-locals
    to_email: str,
    workplace_name: str,
    patient_name: str,
    download_link: str = None,
    pdf_attachments: list = None,
    email_clinical_note: bool = False,
    email_care_call_instructions: bool = False,
    download_links: list = None,
):
    """Sends receptionist notification email with patient care instructions and optional PDF attachments."""

    # Build content based on what's being sent
    content_description = []
    if email_clinical_note:
        content_description.append("Clinical Note & Post-Operative Instructions")
    if email_care_call_instructions:
        content_description.append("Care Call Instructions")

    content_text = (
        " and ".join(content_description)
        if content_description
        else "patient information"
    )

    # Don't include care call instructions in email body text - they should only be in PDF
    care_instructions_text = ""

    download_text = f"\n\nDownload Link: {download_link}" if download_link else ""

    # Add attachment info
    attachment_text = ""
    if pdf_attachments:
        attachment_count = len(pdf_attachments)
        attachment_text = f"\n\n{attachment_count} PDF document{'s' if attachment_count > 1 else ''} attached to this email."

    # Add download links info
    download_links_text = ""
    if download_links:
        download_links_text = (
            "\n\nDownload links are also provided in the email for easy access."
        )

    # Handle optional patient name for receptionist emails
    patient_reference = (
        patient_name
        if patient_name and patient_name.strip() and patient_name.strip() != "Patient"
        else "the patient"
    )

    text_content = f"""Dear Reception Team,

Please find the {content_text} for patient: {patient_reference}{download_text}{care_instructions_text}{attachment_text}{download_links_text}

Please follow up with the patient as instructed.

Thank you,
The team at {workplace_name}"""

    # Don't include care call instructions in email HTML - they should only be in PDF
    care_instructions_html = ""

    # Add attachment info to HTML
    attachment_html = ""
    if pdf_attachments:
        attachment_count = len(pdf_attachments)
        attachment_html = f'<p style="margin:16px 0; color:#374151; font-weight:600;">{attachment_count} PDF document{"s" if attachment_count > 1 else ""} attached to this email.</p>'

    # Generate download buttons for each PDF
    download_buttons_html = ""
    if download_links:
        download_buttons_html = '<div style="margin:20px 0;">'
        for link in download_links:
            download_buttons_html += f"""
                  <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; margin:10px 0;">
                    <tr>
                      <td align="center" bgcolor="#0d9488" style="border-radius:8px;">
                        <a href="{link['url']}" target="_blank" rel="noopener noreferrer" style="display:inline-block; padding:12px 24px; color:#ffffff; background:#0d9488; border:1px solid #0d9488; font-weight:600; font-size:16px; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; border-radius:8px; text-decoration:none;">Download {link['name']}</a>
                      </td>
                    </tr>
                  </table>"""
        download_buttons_html += "</div>"

    # Legacy download button (keep for backward compatibility)
    legacy_download_button_html = ""
    if download_link:
        legacy_download_button_html = f"""
                  <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; margin:20px 0;">
                    <tr>
                      <td align="center" bgcolor="#0d9488" style="border-radius:8px;">
                        <a href="{download_link}" target="_blank" rel="noopener noreferrer" style="display:inline-block; padding:12px 24px; color:#ffffff; background:#0d9488; border:1px solid #0d9488; font-weight:600; font-size:16px; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; border-radius:8px;">Download Treatment Summary</a>
                      </td>
                    </tr>
                  </table>"""

    html_content = f"""
<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="x-ua-compatible" content="ie=edge">
    <title>Receptionist Notification</title>
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
      body {{ margin:0; padding:0; background-color:#f6f7f9; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }}
      table {{ border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }}
      img {{ border:0; height:auto; line-height:100%; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }}
      p {{ display:block; margin:13px 0; }}
    </style>
  </head>
  <body style="background-color:#f6f7f9;">
    <center>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; min-width:100%;">
        <tr>
          <td align="center" style="padding:20px 0; background-color:#f6f7f9;">
            <table width="600" cellpadding="0" cellspacing="0" style="border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; background-color:#ffffff; border-radius:8px; box-shadow:0 4px 6px rgba(0,0,0,0.1);">
              <!-- Header -->
              <tr>
                <td style="padding:32px 24px 24px; background:#0d9488; border-radius:8px 8px 0 0; color:#ffffff; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:24px; font-weight:600; text-align:center;">
                  Receptionist Notification
                </td>
              </tr>
              <!-- Content -->
              <tr>
                <td style="padding:24px; color:#374151; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:24px;">
                  <p style="margin:0 0 16px;">Dear Reception Team,</p>
                  <p style="margin:0 0 16px;">Please find the {content_text} for patient: <strong>{patient_reference}</strong></p>
                  {care_instructions_html}
                  {attachment_html}
                  <p style="margin:16px 0;">Please follow up with the patient as instructed.</p>
                  {download_buttons_html}
                  {legacy_download_button_html}
                  <p style="margin:24px 0 0;">Thank you,<br/>The team at {workplace_name}</p>
                </td>
              </tr>
              <!-- Footer -->
              <tr>
                <td style="padding:16px 24px; background:#f8fafc; color:#475569; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:12px; text-align:center;">
                  This is a notification email sent from {workplace_name}.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </center>
  </body>
</html>
"""

    # Create multipart message with proper structure
    msg = email.mime.multipart.MIMEMultipart("mixed")
    msg["From"] = (
        f"{workplace_name} <{getattr(settings, 'DEFAULT_FROM_EMAIL', settings.EMAIL_HOST_USER)}>"
    )
    msg["To"] = f"Reception Team <{to_email}>"
    msg["Subject"] = f"Patient {content_text} - {patient_reference} - {workplace_name}"

    # Create alternative part for text/html content
    alternative_part = email.mime.multipart.MIMEMultipart("alternative")

    # Add text part
    text_part = email.mime.text.MIMEText(text_content, "plain")
    alternative_part.attach(text_part)

    # Add HTML part
    html_part = email.mime.text.MIMEText(html_content, "html")
    alternative_part.attach(html_part)

    # Attach the alternative part to main message
    msg.attach(alternative_part)

    # Add PDF attachments if provided
    if pdf_attachments:
        for attachment in pdf_attachments:
            pdf_attachment = email.mime.base.MIMEBase("application", "pdf")
            pdf_attachment.set_payload(base64.b64decode(attachment["content"]))
            email.encoders.encode_base64(pdf_attachment)
            pdf_attachment.add_header(
                "Content-Disposition",
                f'attachment; filename="{attachment["filename"]}"',
            )
            msg.attach(pdf_attachment)

    # SMTP.com MIME endpoint format
    payload = {
        "channel": getattr(settings, "SMTP_CHANNEL", ""),
        "recipients": {"to": [{"name": "Reception Team", "address": to_email}]},
        "originator": {
            "from": {
                "name": workplace_name,
                "address": getattr(
                    settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                ),
            }
        },
        "mime": msg.as_string(),
    }

    return send_via_smtp_api(payload)


def send_Post_Instruction_email_with_attachment(  # pylint: disable=too-many-arguments, too-many-positional-arguments, too-many-locals, too-many-branches, too-many-statements
    to_email: str,
    workplace_name: str,
    patient_name: str,
    pdf_base64: str = None,
    patient_id: str = None,
    download_url: str = None,
    pdf_attachments: list = None,
    download_urls: list = None,
    document_type: str = "clinical_note",  # "clinical_note", "post_op", or "both"
):
    """Sends post-operative instruction email with PDF attachment(s) - supports single or multiple PDFs."""

    # Handle optional patient name - use generic greeting if name is not provided or is default
    greeting_name = (
        patient_name
        if patient_name and patient_name.strip() and patient_name.strip() != "Patient"
        else ""
    )
    greeting = f"Dear {greeting_name}," if greeting_name else "Dear Patient,"

    # Build download buttons HTML
    download_buttons_html = ""
    if download_urls and len(download_urls) > 0:
        download_buttons_html = '<div style="margin:20px 0;">'
        for link in download_urls:
            download_buttons_html += f"""
                <div style="text-align:center; margin:12px 0;">
                    <a href="{link['url']}" target="_blank" rel="noopener noreferrer" style="display:inline-block; padding:12px 24px; background-color:#0d9488; color:#ffffff; text-decoration:none; border-radius:6px; font-weight:600;">Download {link['name']}</a>
                </div>"""
        download_buttons_html += "</div>"
    elif download_url:
        # Set button text based on document type
        if document_type == "post_op":
            button_text = "Download Post-Operative Instructions"
        elif document_type == "clinical_note":
            button_text = "Download Clinical Note"
        else:
            button_text = "Download Document"

        download_buttons_html = f"""
            <div style="text-align:center; margin:24px 0;">
                <a href="{download_url}" target="_blank" rel="noopener noreferrer" style="display:inline-block; padding:12px 24px; background-color:#0d9488; color:#ffffff; text-decoration:none; border-radius:6px; font-weight:600;">{button_text}</a>
            </div>"""

    text_content = f"""{greeting}

Thank you for visiting {workplace_name} today. We are committed to ensuring your recovery is smooth and successful.

Your clinical note and post-operative instructions are attached to this email as a PDF. The clinical note PDF is password-protected to comply with HIPAA regulations; the password is the patient's year of birth (e.g., if born in 1990, use 1990).

Important:
• It is very important that you carefully review and follow the post-operative instructions provided.
• Following them closely will help minimise discomfort, prevent complications, and promote optimal healing. If you experience any unusual symptoms or have questions, please don't hesitate to contact us.

We look forward to seeing you at your next appointment.

Best regards,
The Team at {workplace_name}"""

    # HTML version
    email_body_html = f"""<p style="margin:0 0 16px;">{greeting}</p>
              <p style="margin:0 0 16px;">Thank you for visiting {workplace_name} today. We are committed to ensuring your recovery is smooth and successful.</p>
              <p style="margin:0 0 16px;">Your clinical note and post-operative instructions are attached to this email as a PDF. The clinical note PDF is password-protected to comply with HIPAA regulations; the password is the patient's year of birth (e.g., if born in 1990, use 1990).</p>
              <div style="margin:20px 0; padding:16px 20px; background-color:#fef3c7; border-left:5px solid:#f59e0b; border-radius:4px; width:100%; box-sizing:border-box;">
                <p style="margin:0 0 12px; color:#374151; font-size:16px; font-weight:600;">Important:</p>
                <ul style="margin:0; padding-left:20px; color:#374151; font-size:15px; line-height:1.6;">
                  <li style="margin-bottom:8px;">It is very important that you carefully review and follow the post-operative instructions provided.</li>
                  <li>Following them closely will help minimise discomfort, prevent complications, and promote optimal healing. If you experience any unusual symptoms or have questions, please don't hesitate to contact us.</li>
                </ul>
              </div>
              <p style="margin:0 0 16px;">We look forward to seeing you at your next appointment.</p>
              {download_buttons_html}"""

    html_content = f"""
<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="x-ua-compatible" content="ie=edge">
    <title>Post-Operative Instructions</title>
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <!--[if mso]>
      <style type="text/css">
        body, table, td, a {{ font-family: Arial, sans-serif !important; }}
      </style>
    <![endif]-->
    <style>
      /* CSS Reset (safe subset for emails) */
      body {{ margin:0; padding:0; background-color:#f6f7f9; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }}
      table {{ border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }}
      img {{ border:0; height:auto; line-height:100%; outline:none; text-decoration:none; }}
      a {{ text-decoration:none; }}
      /* Dark mode adjustments */
      @media (prefers-color-scheme: dark) {{
        body {{ background-color:#0b0e11 !important; }}
      }}
      /* Mobile */
      @media only screen and (max-width: 600px) {{
        .container {{ width:100% !important; padding:0 16px !important; }}
        .content {{ padding:20px !important; }}
        .btn a {{ display:block !important; width:100% !important; }}
      }}
    </style>
  </head>
  <body style="background-color:#f6f7f9;">
    <center role="article" aria-roledescription="email" lang="en"
      style="width:100%; background-color:#f6f7f9;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; min-width:100%;">
        <tr>
          <td align="center" style="padding:20px 0; background-color:#f6f7f9;">
            <table width="600" cellpadding="0" cellspacing="0" style="border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; background-color:#ffffff; border-radius:8px; box-shadow:0 4px 6px rgba(0,0,0,0.1);">
              <!-- Header -->
              <tr>
                <td style="padding:32px 24px 24px; background:#0d9488; border-radius:8px 8px 0 0; color:#ffffff; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:24px; font-weight:600; text-align:center;">
                  Dental Visit {workplace_name}
                </td>
              </tr>
              <!-- Content -->
              <tr>
                <td style="padding:24px; color:#374151; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:24px;">
                  {email_body_html}
                  <p style="margin:24px 0 0;">Best regards,<br/>The Team at {workplace_name}</p>
                </td>
              </tr>
              <!-- Footer -->
              <tr>
                <td style="padding:16px 24px; background:#f8fafc; color:#475569; font-family:Segoe UI, Roboto, Helvetica, Arial, sans-serif; font-size:12px; text-align:center;">
                  This is a transactional email sent from {workplace_name}.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </center>
  </body>
</html>
"""

    # Create multipart message with proper structure
    msg = email.mime.multipart.MIMEMultipart("mixed")
    msg["From"] = (
        f"{workplace_name} <{getattr(settings, 'DEFAULT_FROM_EMAIL', settings.EMAIL_HOST_USER)}>"
    )
    msg["To"] = f"{patient_name or 'Patient'} <{to_email}>"
    # Set subject line based on document type
    if document_type == "post_op":
        subject = f"Your Post-Operative Instructions - {workplace_name}"
    elif document_type == "clinical_note":
        subject = f"Your Clinical Note - {workplace_name}"
    elif document_type == "both":
        subject = f"Your Clinical Note & Post-Operative Instructions - {workplace_name}"
    else:
        subject = f"Your Medical Documents - {workplace_name}"

    msg["Subject"] = subject

    # Create alternative part for text/html content
    alternative_part = email.mime.multipart.MIMEMultipart("alternative")

    # Add text part
    text_part = email.mime.text.MIMEText(text_content, "plain")
    alternative_part.attach(text_part)

    # Add HTML part
    html_part = email.mime.text.MIMEText(html_content, "html")
    alternative_part.attach(html_part)

    # Attach the alternative part to main message
    msg.attach(alternative_part)

    # Add PDF attachment(s)
    if pdf_attachments:
        # Multiple PDFs mode (new feature)
        for attachment in pdf_attachments:
            pdf_part = email.mime.base.MIMEBase("application", "pdf")
            pdf_part.set_payload(base64.b64decode(attachment["content"]))
            email.encoders.encode_base64(pdf_part)
            pdf_part.add_header(
                "Content-Disposition",
                f'attachment; filename="{attachment["filename"]}"',
            )
            msg.attach(pdf_part)
    elif pdf_base64:
        # Single PDF mode (backward compatibility)
        pdf_part = email.mime.base.MIMEBase("application", "pdf")
        pdf_part.set_payload(base64.b64decode(pdf_base64))
        email.encoders.encode_base64(pdf_part)

        # Generate filename based on document type and patient ID
        if document_type == "post_op":
            filename_prefix = "Post_Operative_Instructions"
        elif document_type == "clinical_note":
            filename_prefix = "Clinical_Note"
        else:
            filename_prefix = "Document"

        if patient_id:
            filename = f"{filename_prefix}_{patient_id}.pdf"
        else:
            filename = f"{filename_prefix}_{patient_name.replace(' ', '_')}.pdf"

        pdf_part.add_header("Content-Disposition", f'attachment; filename="{filename}"')
        msg.attach(pdf_part)

    # SMTP.com MIME endpoint format
    payload = {
        "channel": getattr(settings, "SMTP_CHANNEL", ""),
        "recipients": {
            "to": [{"name": patient_name or "Patient", "address": to_email}]
        },
        "originator": {
            "from": {
                "name": workplace_name,
                "address": getattr(
                    settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                ),
            }
        },
        "mime": msg.as_string(),
    }

    return send_via_smtp_api(payload)


def send_backup_codes_email(to_email: str, backup_codes: list[str]):
    """Send a dedicated email that lists admin 2FA backup codes."""

    text_lines = [
        "Keep these backup codes in a safe place.",
        "Each code can be used once if you lose access to your authenticator app.",
        "",
    ] + [f"- {c}" for c in backup_codes]

    text_content = "\n".join(text_lines)
    html_list_items = "".join([f"<li>{c}</li>" for c in backup_codes])
    html_content = f"""
<div style='font-family:sans-serif;max-width:520px;margin:auto;'>
  <h2 style='color:#0d9488;'>SmileScribeAI - Admin 2FA Backup Codes</h2>
  <p>Keep these backup codes in a safe place. Each code can be used once if you lose access to your authenticator app.</p>
  <ul style='background:#f1f5f9;padding:16px;margin:16px 0;border-radius:8px;font-weight:600;color:#0f172a;'>
    {html_list_items}
  </ul>
  <p style='margin-top:24px;font-size:0.9rem;color:#4b5563;'>
    Anyone with these codes can access your admin account. Do not share them and store them securely.
  </p>
</div>
"""

    msg = email.mime.multipart.MIMEMultipart("mixed")
    msg["From"] = (
        f"SmileScribeAI <{getattr(settings, 'DEFAULT_FROM_EMAIL', settings.EMAIL_HOST_USER)}>"
    )
    msg["To"] = f"Admin <{to_email}>"
    msg["Subject"] = "SmileScribeAI - Admin 2FA Backup Codes"

    alternative_part = email.mime.multipart.MIMEMultipart("alternative")
    text_part = email.mime.text.MIMEText(text_content, "plain")
    alternative_part.attach(text_part)
    html_part = email.mime.text.MIMEText(html_content, "html")
    alternative_part.attach(html_part)
    msg.attach(alternative_part)

    payload = {
        "channel": getattr(settings, "SMTP_CHANNEL", ""),
        "recipients": {"to": [{"name": "Admin", "address": to_email}]},
        "originator": {
            "from": {
                "name": "SmileScribeAI",
                "address": getattr(
                    settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                ),
            }
        },
        "mime": msg.as_string(),
    }

    return send_via_smtp_api(payload)


# Send a notification email when a subscription payment is successful.
def send_invoice_success_email(
    to_email: str,
    full_name: str,
    amount: float,
    currency: str,
    invoice_pdf_url: str,
    tenant_name: str,
):
    """
    Send a success email with invoice details using SMTP.com API.
    """
    try:
        subject = f"Payment Successful - SmileScribe AI Invoice for {tenant_name}"

        # Format amount for display
        display_amount = f"{amount:.2f} {currency.upper()}"

        html_content = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #0f766e; text-align: center;">Payment Successful!</h2>
            <p>Hi {full_name},</p>
            <p>Thank you for your payment for <strong>{tenant_name}</strong>. Your SmileScribe AI subscription is active and your records have been updated.</p>

            <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
                <h3 style="margin-top: 0; color: #1e293b;">Bill Summary</h3>
                <p style="margin: 5px 0;"><strong>Amount Paid:</strong> {display_amount}</p>
                <p style="margin: 5px 0;"><strong>Status:</strong> Paid</p>
            </div>

            <div style="text-align: center; margin: 30px 0;">
                <a href="{invoice_pdf_url}" style="background-color: #0f766e; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">📄 View Invoice (PDF)</a>
            </div>

            <p style="color: #64748b; font-size: 14px;">If you have any questions, please contact our billing team at {settings.DEFAULT_FROM_EMAIL}.</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
            <p style="text-align: center; color: #94a3b8; font-size: 12px;">The SmileScribe AI Team</p>
        </div>
        """

        text_content = f"""
        Payment Successful!

        Hi {full_name},

        Thank you for your payment for {tenant_name}. Your invoice is ready.

        Amount Paid: {display_amount}
        Status: Paid

        View your invoice here: {invoice_pdf_url}

        Best regards,
        The SmileScribe AI Team
        """

        msg = email.mime.multipart.MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.DEFAULT_FROM_EMAIL
        msg["To"] = to_email

        msg.attach(email.mime.text.MIMEText(text_content, "plain", "utf-8"))
        msg.attach(email.mime.text.MIMEText(html_content, "html", "utf-8"))

        payload = {
            "channel": getattr(settings, "SMTP_CHANNEL", ""),
            "recipients": {"to": [{"name": full_name, "address": to_email}]},
            "originator": {
                "from": {
                    "name": "SmileScribe AI Finance",
                    "address": settings.DEFAULT_FROM_EMAIL,
                }
            },
            "mime": msg.as_string(),
        }

        return send_via_smtp_api(payload)

    except Exception as e:
        logger.error(f"Error sending invoice email to {to_email}: {e}")
        return False


# Send a notification email when a subscription is about to expire or renew.
def send_subscription_expiry_email(
    to_email: str,
    full_name: str,
    days_remaining: int,
    expiry_date: str,
    tenant_name: str,
    is_trial: bool = False,
):
    """
    Send an expiry warning email using SMTP.com API.
    """
    try:
        if is_trial:
            subject = f"Your Free Trial Ends in {days_remaining} Days - SmileScribe AI"
            plan_type = "Free Trial"
            action_text = "Subscribe Now"
        else:
            subject = (
                f"Your Subscription Renews in {days_remaining} Days - SmileScribe AI"
            )
            plan_type = "Pro Plan"
            action_text = "Manage Subscription"

        html_content = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #0f766e; text-align: center;">Subscription Update</h2>
            <p>Hi {full_name},</p>
            <p>We're reaching out to let you know that the {plan_type} for <strong>{tenant_name}</strong> will {'expire' if is_trial else 'renew'} in <strong>{days_remaining} day{'s' if days_remaining > 1 else ''}</strong>.</p>

            <div style="background-color: #fffbeb; padding: 20px; border-radius: 8px; border: 1px solid #fef3c7; margin: 20px 0;">
                <p style="margin: 0; color: #92400e;"><strong>{plan_type} End Date:</strong> {expiry_date}</p>
            </div>

            <p>To ensure uninterrupted service and keep generating your clinical notes seamlessly, please ensure your payment details are up to date.</p>

            <div style="text-align: center; margin: 30px 0;">
                <a href="https://{tenant_name}.dentalnote.ai/dashboard/subscription" style="background-color: #0f766e; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">{action_text}</a>
            </div>

            <p style="color: #64748b; font-size: 14px;">If you have any questions or need help, please reply to this email or contact support.</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
            <p style="text-align: center; color: #94a3b8; font-size: 12px;">The SmileScribe AI Team</p>
        </div>
        """

        text_content = f"""
        Subscription Update

        Hi {full_name},

        The {plan_type} for {tenant_name} will {'expire' if is_trial else 'renew'} in {days_remaining} days on {expiry_date}.

        Please visit your dashboard to manage your subscription:
        https://{tenant_name}.dentalnote.ai/dashboard/subscription

        Best regards,
        The SmileScribe AI Team
        """

        msg = email.mime.multipart.MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.DEFAULT_FROM_EMAIL
        msg["To"] = to_email

        msg.attach(email.mime.text.MIMEText(text_content, "plain", "utf-8"))
        msg.attach(email.mime.text.MIMEText(html_content, "html", "utf-8"))

        payload = {
            "channel": getattr(settings, "SMTP_CHANNEL", ""),
            "recipients": {"to": [{"name": full_name, "address": to_email}]},
            "originator": {
                "from": {
                    "name": "SmileScribe AI",
                    "address": settings.DEFAULT_FROM_EMAIL,
                }
            },
            "mime": msg.as_string(),
        }

        return send_via_smtp_api(payload)

    except Exception as e:
        logger.error(f"Error sending subscription expiry email to {to_email}: {e}")
        return False
