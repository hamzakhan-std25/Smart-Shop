from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.cart import Cart, CartItem
from app.models.catalog import ProductVariant
from app.models.order import Order, OrderItem, OrderStatus
from app.models.user import User


async def expire_abandoned_orders(db: AsyncSession) -> int:
    """Restore reserved stock for PENDING orders whose TTL has expired."""
    now = datetime.now(UTC)
    stale_stmt = (
        select(Order)
        .where(Order.status == OrderStatus.PENDING, Order.expires_at < now)
        .options(selectinload(Order.items))
        .with_for_update(skip_locked=True)
    )
    stale_orders = (await db.scalars(stale_stmt)).all()
    if not stale_orders:
        return 0

    for order in stale_orders:
        variant_ids = sorted([i.variant_id for i in order.items if i.variant_id is not None])
        if variant_ids:
            variants = {
                v.id: v
                for v in (
                    await db.scalars(
                        select(ProductVariant)
                        .where(ProductVariant.id.in_(variant_ids))
                        .order_by(ProductVariant.id)
                        .with_for_update()
                    )
                ).all()
            }
            for item in order.items:
                if item.variant_id and item.variant_id in variants:
                    variants[item.variant_id].stock_quantity += item.quantity

        order.status = OrderStatus.CANCELLED

    await db.commit()
    return len(stale_orders)


async def create_atomic_order(
    db: AsyncSession,
    user: User,
    shipping_address: str,
    payment_provider: str,
) -> Order:
    # Reclaim expired inventory before validating current checkout
    await expire_abandoned_orders(db)

    cart_stmt = (
        select(Cart)
        .where(Cart.user_id == user.id)
        .options(selectinload(Cart.items).selectinload(CartItem.variant).selectinload(ProductVariant.product))
    )
    cart = await db.scalar(cart_stmt)
    if not cart or not cart.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your cart is empty.",
        )

    # Sort variant IDs deterministically to avoid row-lock deadlocks under high concurrency
    sorted_cart_items = sorted(cart.items, key=lambda c: c.variant_id)
    variant_ids = [c.variant_id for c in sorted_cart_items]

    locked_variants = {
        v.id: v
        for v in (
            await db.scalars(
                select(ProductVariant)
                .where(ProductVariant.id.in_(variant_ids))
                .order_by(ProductVariant.id)
                .with_for_update()
            )
        ).all()
    }

    total_amount = Decimal("0.00")
    order_items: list[OrderItem] = []

    for c_item in sorted_cart_items:
        variant = locked_variants.get(c_item.variant_id)
        if not variant or variant.stock_quantity < c_item.quantity:
            await db.rollback()
            available = variant.stock_quantity if variant else 0
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Insufficient stock for SKU {variant.sku if variant else c_item.variant_id} (available: {available}).",
            )

        variant.stock_quantity -= c_item.quantity
        line_total = variant.price * c_item.quantity
        total_amount += line_total

        order_items.append(
            OrderItem(
                variant_id=variant.id,
                product_title=variant.product.title,
                variant_label=f"{variant.color} / {variant.size}",
                sku=variant.sku,
                unit_price=variant.price,
                quantity=c_item.quantity,
            )
        )

    order = Order(
        user_id=user.id,
        status=OrderStatus.PENDING,
        total_amount=total_amount,
        shipping_address=shipping_address,
        payment_provider=payment_provider,
        items=order_items,
    )
    db.add(order)

    # Clear database cart atomically within the same transaction
    await db.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
    await db.commit()

    refreshed = await db.scalar(
        select(Order).where(Order.id == order.id).options(selectinload(Order.items))
    )
    return refreshed  # type: ignore[return-value]