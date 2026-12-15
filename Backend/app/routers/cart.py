import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.cart import Cart, CartItem
from app.models.catalog import ProductVariant
from app.models.user import User
from app.schemas.cart import (
    CartItemInput,
    CartItemOut,
    CartItemUpdate,
    CartMergeRequest,
    CartOut,
    CartValidateResponse,
    StockValidationItem,
)

router = APIRouter(prefix="/api/v1/cart", tags=["cart"])


async def _get_or_create_cart(db: AsyncSession, user_id: uuid.UUID) -> Cart:
    stmt = (
        select(Cart)
        .where(Cart.user_id == user_id)
        .options(selectinload(Cart.items).selectinload(CartItem.variant).selectinload(ProductVariant.product))
    )
    cart = await db.scalar(stmt)
    if not cart:
        cart = Cart(user_id=user_id)
        db.add(cart)
        await db.commit()
        cart = await db.scalar(stmt)
    return cart


def _serialize_cart(cart: Cart) -> CartOut:
    items_out: list[CartItemOut] = []
    subtotal = Decimal("0.00")
    total_items = 0

    for item in cart.items:
        v = item.variant
        line_total = v.price * item.quantity
        subtotal += line_total
        total_items += item.quantity
        items_out.append(
            CartItemOut(
                id=item.id,
                variant_id=v.id,
                product_title=v.product.title,
                product_slug=v.product.slug,
                size=v.size,
                color=v.color,
                unit_price=v.price,
                quantity=item.quantity,
                available_stock=v.stock_quantity,
                image_url=v.image_url,
                line_total=line_total,
            )
        )

    return CartOut(items=items_out, total_items=total_items, subtotal=subtotal)


@router.post("/validate", response_model=CartValidateResponse)
async def validate_cart_stock(
    payload: CartMergeRequest,
    db: AsyncSession = Depends(get_db),
):
    variant_ids = [i.variant_id for i in payload.items]
    variants = {
        v.id: v
        for v in (
            await db.scalars(select(ProductVariant).where(ProductVariant.id.in_(variant_ids)))
        ).all()
    }

    results: list[StockValidationItem] = []
    all_valid = True
    for entry in payload.items:
        variant = variants.get(entry.variant_id)
        available = variant.stock_quantity if variant else 0
        valid = variant is not None and entry.quantity <= available
        if not valid:
            all_valid = False
        results.append(
            StockValidationItem(
                variant_id=entry.variant_id,
                requested=entry.quantity,
                available=available,
                valid=valid,
            )
        )

    return CartValidateResponse(is_valid=all_valid, results=results)


@router.get("", response_model=CartOut)
async def get_cart(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cart = await _get_or_create_cart(db, user.id)
    return _serialize_cart(cart)


@router.post("/items", response_model=CartOut)
async def add_cart_item(
    payload: CartItemInput,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    variant = await db.scalar(select(ProductVariant).where(ProductVariant.id == payload.variant_id))
    if not variant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Variant not found.")

    cart = await _get_or_create_cart(db, user.id)
    existing = next((i for i in cart.items if i.variant_id == payload.variant_id), None)

    new_qty = (existing.quantity if existing else 0) + payload.quantity
    if new_qty > variant.stock_quantity:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {variant.stock_quantity} units available in stock.",
        )

    if existing:
        existing.quantity = new_qty
    else:
        db.add(CartItem(cart_id=cart.id, variant_id=payload.variant_id, quantity=payload.quantity))

    await db.commit()
    cart = await _get_or_create_cart(db, user.id)
    return _serialize_cart(cart)


@router.patch("/items/{item_id}", response_model=CartOut)
async def update_cart_item(
    item_id: uuid.UUID,
    payload: CartItemUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cart = await _get_or_create_cart(db, user.id)
    item = next((i for i in cart.items if i.id == item_id), None)
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cart item not found.")

    if payload.quantity > item.variant.stock_quantity:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {item.variant.stock_quantity} units available.",
        )

    item.quantity = payload.quantity
    await db.commit()
    cart = await _get_or_create_cart(db, user.id)
    return _serialize_cart(cart)


@router.delete("/items/{item_id}", response_model=CartOut)
async def delete_cart_item(
    item_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cart = await _get_or_create_cart(db, user.id)
    item = next((i for i in cart.items if i.id == item_id), None)
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cart item not found.")

    await db.delete(item)
    await db.commit()
    cart = await _get_or_create_cart(db, user.id)
    return _serialize_cart(cart)


@router.post("/merge", response_model=CartOut)
async def merge_guest_cart(
    payload: CartMergeRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cart = await _get_or_create_cart(db, user.id)
    existing_map = {item.variant_id: item for item in cart.items}

    for entry in payload.items:
        variant = await db.scalar(select(ProductVariant).where(ProductVariant.id == entry.variant_id))
        if not variant or variant.stock_quantity <= 0:
            continue

        if entry.variant_id in existing_map:
            item = existing_map[entry.variant_id]
            item.quantity = min(item.quantity + entry.quantity, variant.stock_quantity)
        else:
            capped_qty = min(entry.quantity, variant.stock_quantity)
            db.add(CartItem(cart_id=cart.id, variant_id=entry.variant_id, quantity=capped_qty))

    await db.commit()
    cart = await _get_or_create_cart(db, user.id)
    return _serialize_cart(cart)