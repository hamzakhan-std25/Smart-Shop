import logging

import resend

from app.core.config import settings
from app.models.order import Order

logger = logging.getLogger(__name__)


def send_order_confirmation_email(to_email: str, customer_name: str, order: Order) -> None:
    if not settings.RESEND_API_KEY:
        logger.info(
            "RESEND_API_KEY not set; skipping order confirmation email for order %s to %s",
            order.id,
            to_email,
        )
        return

    resend.api_key = settings.RESEND_API_KEY

    items_html = "".join(
        f"<li>{item.product_title} ({item.variant_label}) × {item.quantity} — "
        f"${(item.unit_price * item.quantity):.2f}</li>"
        for item in order.items
    )

    html_body = f"""
    <div style="font-family: sans-serif; max-width: 560px; margin: auto;">
      <h2>Thank you for your order, {customer_name}!</h2>
      <p>Your payment has been confirmed and your order is now being prepared.</p>
      <p><strong>Order ID:</strong> {order.id}</p>
      <p><strong>Payment Method:</strong> {order.payment_provider.upper()}</p>
      <ul>{items_html}</ul>
      <p><strong>Total Paid:</strong> ${order.total_amount:.2f}</p>
      <p><strong>Shipping Address:</strong><br/>{order.shipping_address}</p>
    </div>
    """

    try:
        resend.Emails.send(
            {
                "from": "Smart Shop <onboarding@resend.dev>",
                "to": [to_email],
                "subject": f"Order Confirmed — #{str(order.id)[:8].upper()}",
                "html": html_body,
            }
        )
    except Exception:
        logger.exception("Failed to send order confirmation email for order %s", order.id)