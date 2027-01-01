import asyncio
import hashlib
import hmac
import uuid

import stripe
from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user, get_current_user_id
from app.models.catalog import ProductVariant  # adjust import path if yours is app.models.product
from app.models.order import Order, OrderStatus
from app.models.user import User
from app.models.user_event import EventType, UserEvent
from app.schemas.order import CheckoutRequest, CheckoutResponse, OrderOut
from app.services.checkout_service import create_atomic_order
from app.services.email_service import send_order_confirmation_email

router = APIRouter(prefix="/api/v1", tags=["checkout-orders"])


def compute_local_hmac(order_id: str, status_str: str) -> str:
    payload = f"{order_id}:{status_str}".encode()
    secret = settings.LOCAL_PAYMENT_WEBHOOK_SECRET.encode("utf-8")
    return hmac.new(secret, payload, hashlib.sha256).hexdigest()


async def _log_purchase_events(db: AsyncSession, order: Order) -> None:
    """Record server-side purchase events after an order transitions to PAID."""
    variant_ids = [item.variant_id for item in order.items if item.variant_id]
    if not variant_ids:
        return

    product_ids = set(
        (
            await db.scalars(
                select(ProductVariant.product_id).where(ProductVariant.id.in_(variant_ids))
            )
        ).all()
    )
    for product_id in product_ids:
        db.add(
            UserEvent(
                user_id=order.user_id,
                product_id=product_id,
                event_type=EventType.PURCHASE,
            )
        )


@router.post("/checkout", response_model=CheckoutResponse, status_code=status.HTTP_201_CREATED)
async def initiate_checkout(
    payload: CheckoutRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await create_atomic_order(
        db=db,
        user=user,
        shipping_address=payload.shipping_address,
        payment_provider=payload.payment_provider,
    )

    if payload.payment_provider == "stripe":
        if not settings.STRIPE_SECRET_KEY:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Stripe is not configured on the server.",
            )
        stripe.api_key = settings.STRIPE_SECRET_KEY
        line_items = [
            {
                "price_data": {
                    "currency": "usd",
                    "product_data": {
                        "name": f"{item.product_title} ({item.variant_label})",
                    },
                    "unit_amount": int(item.unit_price * 100),
                },
                "quantity": item.quantity,
            }
            for item in order.items
        ]
        # Non-blocking Stripe API call so the FastAPI event loop stays free
        session = await asyncio.to_thread(
            stripe.checkout.Session.create,
            mode="payment",
            customer_email=user.email,
            line_items=line_items,
            metadata={"order_id": str(order.id)},
            success_url=f"{settings.FRONTEND_URL}/orders?success=1&order_id={order.id}",
            cancel_url=f"{settings.FRONTEND_URL}/checkout?cancelled=1",
        )
        order.payment_reference = session.id
        await db.commit()
        checkout_url = session.url or f"{settings.FRONTEND_URL}/orders"
    else:
        # JazzCash / EasyPaisa sandbox gateway initiation with HMAC signature
        ref = f"{payload.payment_provider.upper()}-{uuid.uuid4().hex[:12]}"
        order.payment_reference = ref
        await db.commit()
        sig = compute_local_hmac(str(order.id), "PAID")
        checkout_url = (
            f"{settings.FRONTEND_URL}/checkout/local-gateway"
            f"?order_id={order.id}&provider={payload.payment_provider}&ref={ref}&sig={sig}"
        )

    return CheckoutResponse(
        order=OrderOut.model_validate(order),
        checkout_url=checkout_url,
    )


@router.post("/webhooks/stripe")
async def stripe_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    stripe_signature: str | None = Header(default=None, alias="Stripe-Signature"),
    db: AsyncSession = Depends(get_db),
):
    if not settings.STRIPE_WEBHOOK_SECRET or not stripe_signature:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing signature.")

    raw_body = await request.body()
    stripe.api_key = settings.STRIPE_SECRET_KEY

    try:
        event = stripe.Webhook.construct_event(
            payload=raw_body,
            sig_header=stripe_signature,
            secret=settings.STRIPE_WEBHOOK_SECRET,
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Stripe webhook signature.",
        ) from None

    if event["type"] == "checkout.session.completed":
        session_obj = event["data"]["object"]
        order_id_str = (session_obj.get("metadata") or {}).get("order_id")
        if not order_id_str:
            return {"status": "ignored"}

        # Single JOIN query for order + items
        order = (
            await db.scalars(
                select(Order)
                .where(Order.id == uuid.UUID(order_id_str))
                .options(joinedload(Order.items))
            )
        ).unique().first()
        if not order:
            return {"status": "order_not_found"}

        # Idempotency guard: do nothing if already PAID
        if order.status == OrderStatus.PAID:
            return {"status": "already_processed"}

        order.status = OrderStatus.PAID
        order.payment_reference = session_obj.get("id") or order.payment_reference
        await _log_purchase_events(db, order)
        await db.commit()

        user = await db.scalar(select(User).where(User.id == order.user_id))
        if user:
            background_tasks.add_task(
                send_order_confirmation_email,
                user.email,
                user.full_name,
                order,
            )

    return {"status": "ok"}


@router.post("/webhooks/local-payment")
async def local_payment_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_local_signature: str | None = Header(default=None, alias="X-Local-Signature"),
    db: AsyncSession = Depends(get_db),
):
    body = await request.json()
    order_id_str = str(body.get("order_id", ""))
    payment_status = str(body.get("status", ""))

    if not order_id_str or not x_local_signature:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid payload.")

    expected_sig = compute_local_hmac(order_id_str, payment_status)
    if not hmac.compare_digest(expected_sig, x_local_signature):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid HMAC signature.")

    # Single JOIN query for order + items
    order = (
        await db.scalars(
            select(Order)
            .where(Order.id == uuid.UUID(order_id_str))
            .options(joinedload(Order.items))
        )
    ).unique().first()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order.status == OrderStatus.PAID:
        return {"status": "already_processed"}

    if payment_status == "PAID":
        order.status = OrderStatus.PAID
        await _log_purchase_events(db, order)
        await db.commit()

        user = await db.scalar(select(User).where(User.id == order.user_id))
        if user:
            background_tasks.add_task(
                send_order_confirmation_email,
                user.email,
                user.full_name,
                order,
            )

    return {"status": "ok", "order_status": order.status.value}


@router.get("/orders", response_model=list[OrderOut])
async def list_my_orders(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Order)
        .where(Order.user_id == user_id)
        .options(joinedload(Order.items))
        .order_by(desc(Order.created_at))
    )
    return list((await db.scalars(stmt)).unique().all())


@router.get("/orders/{order_id}", response_model=OrderOut)
async def get_my_order_detail(
    order_id: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Order)
        .where(Order.id == order_id, Order.user_id == user_id)
        .options(joinedload(Order.items))
    )
    order = (await db.scalars(stmt)).unique().first()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    return order