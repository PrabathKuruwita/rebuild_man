import html
import logging
import time
from django.conf import settings
from django.core.mail import get_connection, send_mail, EmailMultiAlternatives
from decouple import config

from .background import run_later

logger = logging.getLogger(__name__)

RETRY_AFTER = 10  # seconds


def send_email_later(subject, message, recipient, html_message=None):
    """Send one email in the background. Nobody waits for the mail server."""
    run_later('email', _send_email, subject, message, recipient, html_message)


def _send_email(subject, message, recipient, html_message):
    def send():
        send_mail(subject, message, settings.DEFAULT_FROM_EMAIL, [recipient], html_message=html_message)

    try:
        send()
    except OSError as error:  # includes every SMTP error
        logger.warning("Email '%s' was not sent, trying once more: %s", subject, type(error).__name__)
        time.sleep(RETRY_AFTER)
        send()

CATEGORY_LABELS = {
    'SPECIAL_OCCASION': ('Special Occasion', '#8b5cf6', '#f5f3ff'),
    'FUNDRAISING': ('Fundraising Event', '#059669', '#ecfdf5'),
    'URGENT_NEED': ('Urgent Need Alert', '#dc2626', '#fef2f2'),
    'ANNOUNCEMENT': ('General News', '#0284c7', '#f0f9ff'),
}


def build_broadcast_email_html(
    title: str,
    category: str,
    content: str,
    image_url: str,
    cta_text: str,
    cta_link: str,
    frontend_url: str,
) -> str:
    label, accent_color, badge_bg = CATEGORY_LABELS.get(
        category, ('Platform Announcement', '#0d9488', '#f0fdfa')
    )
    safe_title = html.escape(title or 'NeedMap Announcement')
    safe_content = html.escape(content or '').replace('\n', '<br/>')
    safe_cta_text = html.escape(cta_text or 'View Campaign / Donate Now')

    resolved_cta_link = (cta_link or '/needs').strip()
    if resolved_cta_link.startswith('/'):
        resolved_cta_link = f"{frontend_url.rstrip('/')}{resolved_cta_link}"

    logo_url = f"{frontend_url.rstrip('/')}/images/NeedMap_Logo.png"

    banner_block = ""
    if image_url and not image_url.startswith('data:'):
        safe_img_url = html.escape(image_url)
        banner_block = f"""
          <tr>
            <td style="padding: 0;">
              <img src="{safe_img_url}" alt="{safe_title}" style="width: 100%; max-height: 280px; object-fit: cover; display: block; border-bottom: 1px solid #e2e8f0;" />
            </td>
          </tr>
        """

    return f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{safe_title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #334155; line-height: 1.65;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f1f5f9; padding: 32px 12px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.06); overflow: hidden;">
          <!-- Branded Top Header -->
          <tr>
            <td style="background: linear-gradient(90deg, #065f46 0%, #0f766e 100%); background-color: #065f46; padding: 22px 28px; color: #ffffff;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="left" style="vertical-align: middle;">
                    <div style="font-size: 20px; font-weight: 800; letter-spacing: 0.3px; color: #ffffff;">NeedMap</div>
                    <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.2px; color: #a7f3d0; margin-top: 2px;">National Healthcare Donation Platform</div>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <span style="display: inline-block; padding: 5px 12px; background-color: {badge_bg}; color: {accent_color}; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px;">
                      {label}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          {banner_block}

          <!-- Body Content -->
          <tr>
            <td style="padding: 32px 28px;">
              <div style="margin-bottom: 12px;">
                <span style="display: inline-block; padding: 4px 10px; background-color: {badge_bg}; color: {accent_color}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; border: 1px solid {accent_color}33;">
                  {label}
                </span>
              </div>

              <h1 style="margin: 0 0 16px 0; font-size: 22px; font-weight: 800; color: #0f172a; line-height: 1.35;">
                {safe_title}
              </h1>

              <div style="font-size: 15px; color: #334155; line-height: 1.7; margin-bottom: 28px;">
                {safe_content}
              </div>

              <div style="text-align: left; margin: 28px 0 10px 0;">
                <a href="{html.escape(resolved_cta_link)}" style="background-color: #059669; color: #ffffff; padding: 13px 28px; font-size: 14px; font-weight: 700; text-decoration: none; display: inline-block;">
                  {safe_cta_text} &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 28px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 12px;">
              <p style="margin: 0 0 4px 0; font-weight: 600; color: #475569;">NeedMap Sri Lanka — Verified Healthcare &amp; Community Support</p>
              <p style="margin: 0;">You received this official broadcast because you are a registered supporter on NeedMap.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_broadcast_emails_async(
    recipient_emails: list[str],
    title: str,
    category: str,
    content: str,
    image_url: str,
    cta_text: str,
    cta_link: str,
) -> None:
    """
    Asynchronously sends branded HTML broadcast emails to all recipient emails.
    Supports both Django's EMAIL_HOST_* settings and SMTP_HOST/SMTP_USER/SMTP_PASS env vars.
    Never raises unhandled exceptions so publishing never crashes if SMTP credentials are not configured.
    """
    if not recipient_emails:
        return

    def _worker():
        try:
            frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
            label, _, _ = CATEGORY_LABELS.get(category, ('Announcement', '#0d9488', '#f0fdfa'))
            subject = f"[{label}] {title} – NeedMap"
            plain_body = (
                f"{title}\n"
                f"Category: {label}\n\n"
                f"{content}\n\n"
                f"{cta_text or 'View Campaign'}: {cta_link or f'{frontend_url}/needs'}\n\n"
                f"— The NeedMap Team"
            )
            html_body = build_broadcast_email_html(
                title=title,
                category=category,
                content=content,
                image_url=image_url,
                cta_text=cta_text,
                cta_link=cta_link,
                frontend_url=frontend_url,
            )

            smtp_host = config('SMTP_HOST', default=getattr(settings, 'EMAIL_HOST', ''))
            smtp_port = config('SMTP_PORT', default=getattr(settings, 'EMAIL_PORT', 587), cast=int)
            smtp_user = config('SMTP_USER', default=getattr(settings, 'EMAIL_HOST_USER', ''))
            smtp_pass = config('SMTP_PASS', default=getattr(settings, 'EMAIL_HOST_PASSWORD', ''))
            from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', smtp_user or 'noreply@parithyaga.lk')

            connection = get_connection(
                host=smtp_host or None,
                port=smtp_port or None,
                username=smtp_user or None,
                password=smtp_pass or None,
                fail_silently=True,
            )

            for email_addr in recipient_emails:
                try:
                    msg = EmailMultiAlternatives(
                        subject=subject,
                        body=plain_body,
                        from_email=from_email,
                        to=[email_addr],
                        connection=connection,
                    )
                    msg.attach_alternative(html_body, "text/html")
                    msg.send(fail_silently=True)
                except Exception as item_err:
                    logger.warning(f"[BroadcastEmail] Failed sending to {email_addr}: {item_err}")
        except Exception as err:
            logger.warning(f"[BroadcastEmail] Background email worker warning: {err}")

    run_later('broadcast', _worker)
