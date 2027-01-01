import math
import time
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import Category, Product, ProductVariant  # adjust if your models live elsewhere
from app.models.order import Order, OrderItem, OrderStatus
from app.models.user_event import EVENT_WEIGHTS, EventType, UserEvent

# Simple short-TTL in-memory cache for non-personalized rails (5–15 min)
_CACHE: dict[str, tuple[float, Any]] = {}


def _cache_get(key: str) -> Any | None:
    entry = _CACHE.get(key)
    if not entry:
        return None
    expires_at, value = entry
    if time.monotonic() > expires_at:
        _CACHE.pop(key, None)
        return None
    return value


def _cache_set(key: str, value: Any, ttl_seconds: int = 300) -> None:
    _CACHE[key] = (time.monotonic() + ttl_seconds, value)


# Curated Day-1 cross-category pairings (anchor slug -> companion slugs)
CROSS_CATEGORY_RULES: dict[str, list[str]] = {
    "outerwear": ["hoodies", "t-shirts", "shorts", "accessories", "caps"],
    "jackets": ["hoodies", "t-shirts", "shorts", "accessories", "caps"],
    "hoodies": ["shorts", "t-shirts", "accessories", "caps"],
    "t-shirts": ["shorts", "outerwear", "caps", "accessories"],
    "shorts": ["t-shirts", "hoodies", "caps", "accessories"],
}


def _normalize_vector(vec: list[float]) -> list[float] | None:
    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0.0:
        return None
    return [v / norm for v in vec]


def _product_card_query():
    """Base subquery returning active, in-stock products with min_price and primary_image."""
    variant_stats = (
        select(
            ProductVariant.product_id,
            func.min(ProductVariant.price).label("min_price"),
            func.sum(ProductVariant.stock_quantity).label("total_stock"),
            func.max(ProductVariant.image_url).label("primary_image"),
        )
        .where(ProductVariant.stock_quantity > 0)
        .group_by(ProductVariant.product_id)
        .subquery()
    )

    stmt = (
        select(
            Product.id,
            Product.title,
            Product.slug,
            Product.category_id,
            Category.name.label("category_name"),
            Category.slug.label("category_slug"),
            Product.is_featured,
            Product.created_at,
            variant_stats.c.min_price,
            variant_stats.c.total_stock,
            variant_stats.c.primary_image,
        )
        .join(variant_stats, Product.id == variant_stats.c.product_id)
        .outerjoin(Category, Product.category_id == Category.id)
        .where(Product.is_active.is_(True))
    )
    return stmt, variant_stats


def _row_to_item(row: Any, reason: str, score: float | None = None) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "title": row.title,
        "slug": row.slug,
        "category": row.category_name or "",
        "category_slug": row.category_slug or "",
        "min_price": float(row.min_price) if row.min_price is not None else None,
        "in_stock": bool(row.total_stock and row.total_stock > 0),
        "primary_image": row.primary_image,
        "reason": reason,
        "score": round(float(score), 4) if score is not None else None,
    }


async def get_new_arrivals(
    db: AsyncSession,
    category_id: uuid.UUID | None = None,
    exclude_ids: set[uuid.UUID] | None = None,
    limit: int = 8,
) -> list[dict[str, Any]]:
    exclude_ids = exclude_ids or set()
    cache_key = f"new_arrivals:{category_id}:{limit}"
    cached = None if exclude_ids else _cache_get(cache_key)
    if cached is not None:
        return cached

    stmt, _ = _product_card_query()
    if category_id:
        stmt = stmt.where(Product.category_id == category_id)
    if exclude_ids:
        stmt = stmt.where(Product.id.notin_(exclude_ids))
    stmt = stmt.order_by(desc(Product.created_at)).limit(limit)

    rows = (await db.execute(stmt)).all()
    items = [_row_to_item(r, reason="new_arrival") for r in rows]

    if not exclude_ids:
        _cache_set(cache_key, items, ttl_seconds=600)
    return items


async def get_trending(
    db: AsyncSession,
    category_id: uuid.UUID | None = None,
    exclude_ids: set[uuid.UUID] | None = None,
    limit: int = 8,
    days: int = 30,
) -> list[dict[str, Any]]:
    exclude_ids = exclude_ids or set()
    cache_key = f"trending:{category_id}:{limit}:{days}"
    cached = None if exclude_ids else _cache_get(cache_key)
    if cached is not None:
        return cached

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    events_stmt = select(UserEvent.product_id, UserEvent.event_type, UserEvent.created_at).where(
        UserEvent.created_at >= cutoff
    )
    events = (await db.execute(events_stmt)).all()

    now = datetime.now(timezone.utc)
    scores: dict[uuid.UUID, float] = defaultdict(float)
    for prod_id, ev_type, created_at in events:
        if prod_id in exclude_ids:
            continue
        weight = EVENT_WEIGHTS.get(ev_type, 1)
        age_days = max(0.0, (now - created_at).total_seconds() / 86400.0)
        decay = math.exp(-age_days / 14.0)  # smooth 14-day half-life decay
        scores[prod_id] += weight * decay

    items: list[dict[str, Any]] = []
    seen_ids = set(exclude_ids)

    if scores:
        top_ids = [pid for pid, _ in sorted(scores.items(), key=lambda x: x[1], reverse=True)[: limit * 2]]
        stmt, _ = _product_card_query()
        stmt = stmt.where(Product.id.in_(top_ids))
        if category_id:
            stmt = stmt.where(Product.category_id == category_id)
        rows = (await db.execute(stmt)).all()
        rows_sorted = sorted(rows, key=lambda r: scores.get(r.id, 0.0), reverse=True)
        for r in rows_sorted[:limit]:
            items.append(_row_to_item(r, reason="trending", score=scores.get(r.id)))
            seen_ids.add(r.id)

    # Cold-start / backfill with featured & newest products
    if len(items) < limit:
        remaining = limit - len(items)
        stmt, _ = _product_card_query()
        if category_id:
            stmt = stmt.where(Product.category_id == category_id)
        if seen_ids:
            stmt = stmt.where(Product.id.notin_(seen_ids))
        stmt = stmt.order_by(desc(Product.is_featured), desc(Product.created_at)).limit(remaining)
        fallback_rows = (await db.execute(stmt)).all()
        for r in fallback_rows:
            items.append(_row_to_item(r, reason="trending"))

    if not exclude_ids:
        _cache_set(cache_key, items, ttl_seconds=300)
    return items


async def get_similar_products(
    db: AsyncSession,
    product_id: uuid.UUID,
    exclude_ids: set[uuid.UUID] | None = None,
    limit: int = 8,
) -> list[dict[str, Any]]:
    raw_excludes = set(exclude_ids or set())
    cache_key = f"similar:{product_id}:{limit}"
    if not raw_excludes:
        cached = _cache_get(cache_key)
        if cached is not None:
            return cached

    exclude_ids = raw_excludes
    exclude_ids.add(product_id)

    anchor = (
        await db.execute(
            select(Product, Category.slug.label("category_slug"))
            .outerjoin(Category, Product.category_id == Category.id)
            .where(Product.id == product_id)
        )
    ).first()
    if not anchor:
        return []

    anchor_product = anchor[0]
    anchor_cat_slug = (anchor.category_slug or "").lower()

    anchor_price = await db.scalar(
        select(func.min(ProductVariant.price)).where(ProductVariant.product_id == product_id)
    )
    anchor_price_f = float(anchor_price) if anchor_price is not None else None

    if anchor_product.embedding is None:
        items = await get_trending(
            db, category_id=anchor_product.category_id, exclude_ids=exclude_ids, limit=limit
        )
        if not raw_excludes:
            _cache_set(cache_key, items, ttl_seconds=600)
        return items

    # Restrict to same or adjacent categories
    allowed_slugs = [anchor_cat_slug] + CROSS_CATEGORY_RULES.get(anchor_cat_slug, [])
    allowed_slugs = [s for s in allowed_slugs if s]

    stmt, _ = _product_card_query()
    distance_expr = Product.embedding.cosine_distance(anchor_product.embedding).label("distance")
    stmt = (
        stmt.add_columns(distance_expr)
        .where(Product.id.notin_(exclude_ids), Product.embedding.is_not(None))
        .order_by(distance_expr)
        .limit(limit * 3)
    )
    if allowed_slugs:
        stmt = stmt.where(Category.slug.in_(allowed_slugs))

    rows = (await db.execute(stmt)).all()

    # Fallback if the category-scoped vector search is empty
    if not rows:
        items = await get_trending(
            db, category_id=anchor_product.category_id, exclude_ids=exclude_ids, limit=limit
        )
        if not raw_excludes:
            _cache_set(cache_key, items, ttl_seconds=600)
        return items

    # Apply soft ±30% price-band boost and same-category boost
    scored: list[tuple[float, Any]] = []
    for r in rows:
        sim = max(0.0, 1.0 - float(r.distance))
        price_boost = 0.0
        if anchor_price_f and r.min_price is not None:
            ratio = float(r.min_price) / anchor_price_f
            if 0.7 <= ratio <= 1.3:
                price_boost = 0.08
        cat_boost = 0.05 if r.category_id == anchor_product.category_id else 0.0
        scored.append((sim + price_boost + cat_boost, r))

    scored.sort(key=lambda x: x[0], reverse=True)
    items = [_row_to_item(r, reason="similar_style", score=s) for s, r in scored[:limit]]

    if not raw_excludes:
        _cache_set(cache_key, items, ttl_seconds=600)

    return items



async def get_personalized_home(
    db: AsyncSession,
    user_id: uuid.UUID | None,
    session_id: str | None,
    exclude_ids: set[uuid.UUID] | None = None,
    limit: int = 8,
) -> list[dict[str, Any]]:
    exclude_ids = set(exclude_ids or set())

    if not user_id and not session_id:
        return await get_trending(db, exclude_ids=exclude_ids, limit=limit)

    identity_filter = (
        UserEvent.user_id == user_id if user_id else UserEvent.session_id == session_id
    )
    events = (
        await db.execute(
            select(UserEvent.product_id, UserEvent.event_type)
            .where(identity_filter)
            .order_by(desc(UserEvent.created_at))
            .limit(20)
        )
    ).all()

    if not events:
        return await get_trending(db, exclude_ids=exclude_ids, limit=limit)

    # Exclude purchased, carted, and recently viewed items from Picked for You
    interacted_ids = {row.product_id for row in events}
    exclude_ids.update(interacted_ids)

    prod_embeddings = (
        await db.execute(
            select(Product.id, Product.embedding).where(
                Product.id.in_(interacted_ids), Product.embedding.is_not(None)
            )
        )
    ).all()
    emb_map = {pid: list(emb) for pid, emb in prod_embeddings if emb is not None}

    if not emb_map:
        return await get_trending(db, exclude_ids=exclude_ids, limit=limit)

    # Weighted average of the user's last 10 embedded interactions
    dim = len(next(iter(emb_map.values())))
    acc = [0.0] * dim
    total_weight = 0.0
    used = 0
    for pid, ev_type in events:
        emb = emb_map.get(pid)
        if not emb:
            continue
        w = float(EVENT_WEIGHTS.get(ev_type, 1))
        for i in range(dim):
            acc[i] += emb[i] * w
        total_weight += w
        used += 1
        if used >= 10:
            break

    if total_weight == 0.0:
        return await get_trending(db, exclude_ids=exclude_ids, limit=limit)

    taste_vec = _normalize_vector([v / total_weight for v in acc])
    if not taste_vec:
        return await get_trending(db, exclude_ids=exclude_ids, limit=limit)

    stmt, _ = _product_card_query()
    distance_expr = Product.embedding.cosine_distance(taste_vec).label("distance")
    stmt = (
        stmt.add_columns(distance_expr)
        .where(Product.id.notin_(exclude_ids), Product.embedding.is_not(None))
        .order_by(distance_expr)
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    if not rows:
        return await get_trending(db, exclude_ids=exclude_ids, limit=limit)

    return [
        _row_to_item(r, reason="based_on_history", score=max(0.0, 1.0 - float(r.distance)))
        for r in rows
    ]


async def get_frequently_bought_together(
    db: AsyncSession,
    product_id: uuid.UUID,
    exclude_ids: set[uuid.UUID] | None = None,
    limit: int = 4,
    reason: str = "frequently_bought_together",
) -> list[dict[str, Any]]:
    exclude_ids = set(exclude_ids or set())
    exclude_ids.add(product_id)

    anchor = (
        await db.execute(
            select(Product.id, Category.slug.label("category_slug"))
            .outerjoin(Category, Product.category_id == Category.id)
            .where(Product.id == product_id)
        )
    ).first()
    if not anchor:
        return []

    anchor_price = await db.scalar(
        select(func.min(ProductVariant.price)).where(ProductVariant.product_id == product_id)
    )
    anchor_price_val = Decimal(anchor_price) if anchor_price is not None else None

    # 1. SQL order co-occurrence on completed orders
    completed_statuses = (
        OrderStatus.PAID,
        OrderStatus.SHIPPED,
        OrderStatus.DELIVERED,
    )

    anchor_orders = (
        select(OrderItem.order_id)
        .join(Order, OrderItem.order_id == Order.id)
        .join(ProductVariant, OrderItem.variant_id == ProductVariant.id)
        .where(
            ProductVariant.product_id == product_id,
            Order.status.in_(completed_statuses),
        )
        .subquery()
    )

    
    cooc_rows = (
        await db.execute(
            select(ProductVariant.product_id, func.count(OrderItem.id).label("pair_count"))
            .join(OrderItem, OrderItem.variant_id == ProductVariant.id)
            .where(
                OrderItem.order_id.in_(select(anchor_orders.c.order_id)),
                ProductVariant.product_id.notin_(exclude_ids),
            )
            .group_by(ProductVariant.product_id)
            .order_by(desc("pair_count"))
            .limit(limit * 2)
        )
    ).all()

    items: list[dict[str, Any]] = []
    seen = set(exclude_ids)

    if cooc_rows:
        pair_ids = [r.product_id for r in cooc_rows]
        count_map = {r.product_id: r.pair_count for r in cooc_rows}
        stmt, _ = _product_card_query()
        stmt = stmt.where(Product.id.in_(pair_ids))
        rows = (await db.execute(stmt)).all()
        rows_sorted = sorted(rows, key=lambda r: count_map.get(r.id, 0), reverse=True)
        for r in rows_sorted[:limit]:
            items.append(_row_to_item(r, reason=reason, score=float(count_map.get(r.id, 0))))
            seen.add(r.id)

    # 2. Blend with curated cross-category pairing rules for Day 1 / low order count
    if len(items) < limit:
        remaining = limit - len(items)
        target_slugs = CROSS_CATEGORY_RULES.get((anchor.category_slug or "").lower(), [])
        stmt, variant_stats = _product_card_query()
        stmt = stmt.where(Product.id.notin_(seen))
        if target_slugs:
            stmt = stmt.where(Category.slug.in_(target_slugs))
        if anchor_price_val is not None:
            stmt = stmt.where(variant_stats.c.min_price < anchor_price_val)
        stmt = stmt.order_by(desc(Product.is_featured), desc(Product.created_at)).limit(remaining)
        rule_rows = (await db.execute(stmt)).all()
        for r in rule_rows:
            items.append(_row_to_item(r, reason=reason))
            seen.add(r.id)

    # 3. Final fallback to trending if still short
    if len(items) < limit:
        fallback = await get_trending(db, exclude_ids=seen, limit=limit - len(items))
        for item in fallback:
            item["reason"] = reason
            items.append(item)

    return items


async def get_cart_cross_sell(
    db: AsyncSession,
    cart_product_ids: list[uuid.UUID],
    limit: int = 4,
) -> list[dict[str, Any]]:
    exclude_ids = set(cart_product_ids)
    if not cart_product_ids:
        items = await get_trending(db, limit=limit)
        for i in items:
            i["reason"] = "cross_sell"
        return items

    # Use the highest-intent / first cart item as anchor
    return await get_frequently_bought_together(
        db=db,
        product_id=cart_product_ids[0],
        exclude_ids=exclude_ids,
        limit=limit,
        reason="cross_sell",
    )