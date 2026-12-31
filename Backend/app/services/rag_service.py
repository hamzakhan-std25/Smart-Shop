import asyncio
import uuid

from sqlalchemy import desc, exists, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, joinedload

from app.core.database import AsyncSessionLocal
from app.models.catalog import Product, ProductVariant
from app.models.order import Order
from app.services.embeddings import generate_embedding

in_stock_exists = exists().where(
    ProductVariant.product_id == Product.id,
    ProductVariant.stock_quantity > 0,
)

# Shared eager-load options: 1 single JOIN, skips heavy pgvector embedding column!
_PRODUCT_LOAD_OPTIONS = (
    defer(Product.embedding),
    joinedload(Product.category),
    joinedload(Product.variants),
)


async def retrieve_relevant_products(
    db: AsyncSession,
    query: str,
    limit: int = 4,
) -> list[dict]:
    query_vec = await generate_embedding(query, task_type="RETRIEVAL_QUERY")
    products: list[Product] = []

    if query_vec is not None:
        vec_stmt = (
            select(Product)
            .where(Product.embedding.is_not(None), in_stock_exists)
            .options(*_PRODUCT_LOAD_OPTIONS)
            .order_by(Product.embedding.cosine_distance(query_vec))
            .limit(limit)
        )
        products = list((await db.scalars(vec_stmt)).unique().all())

    # Fallback to keyword search if no embeddings exist yet
    if not products:
        kw_stmt = (
            select(Product)
            .where(
                Product.title.ilike(f"%{query}%") | Product.description.ilike(f"%{query}%"),
                in_stock_exists,
            )
            .options(*_PRODUCT_LOAD_OPTIONS)
            .limit(limit)
        )
        products = list((await db.scalars(kw_stmt)).unique().all())

    cards: list[dict] = []
    for p in products:
        prices = [float(v.price) for v in p.variants]
        total_stock = sum(v.stock_quantity for v in p.variants)
        images = [v.image_url for v in p.variants if v.image_url]
        cards.append(
            {
                "id": str(p.id),
                "title": p.title,
                "slug": p.slug,
                "category": p.category.name if p.category else "",
                "min_price": min(prices) if prices else None,
                "in_stock": total_stock > 0,
                "primary_image": images[0] if images else None,
                "description": (p.description or "")[:180],
                "variants": [
                    f"{v.color}/{v.size} (${float(v.price):.2f}, stock: {v.stock_quantity})"
                    for v in p.variants
                ],
            }
        )
    return cards


async def retrieve_recent_orders(
    db: AsyncSession,
    user_id: uuid.UUID,
    limit: int = 3,
) -> list[dict]:
    stmt = (
        select(Order)
        .where(Order.user_id == user_id)
        .options(joinedload(Order.items))
        .order_by(desc(Order.created_at))
        .limit(limit)
    )
    orders = (await db.scalars(stmt)).unique().all()
    return [
        {
            "order_id": str(o.id)[:8].upper(),
            "status": o.status.value,
            "total": float(o.total_amount),
            "items": [f"{i.product_title} ({i.variant_label}) x{i.quantity}" for i in o.items],
        }
        for o in orders
    ]



def build_system_prompt(products: list[dict], orders: list[dict], contact_url: str = "/contact") -> str:
    product_lines = "\n".join(
        f"- {p['title']} (slug: {p['slug']}, category: {p['category']}, "
        f"from ${(p['min_price'] if p['min_price'] is not None else 0):.2f}, "
        f"in_stock: {p['in_stock']}): {p['description']} | Variants: {', '.join(p['variants'])}"
        for p in products
    ) or "No closely matching products were found in the catalog."

    order_lines = "\n".join(
        f"- Order #{o['order_id']} | Status: {o['status'].upper()} | "
        f"Total: ${o['total']:.2f} | Items: {', '.join(o['items'])}"
        for o in orders
    ) or "No recent order history available (guest or no orders yet)."

    return (
        "You are the Smart Shop AI Shopping Concierge. Be concise, helpful, and grounded strictly "
        "in the catalog and order context below. Never invent prices, stock, or products not listed.\n"
        f"If the customer needs human assistance, has an issue you cannot resolve, or wants to submit a custom inquiry, "
        f"share our contact link using Markdown: [Contact Support]({contact_url}).\n\n"
        f"RELEVANT CATALOG PRODUCTS:\n{product_lines}\n\n"
        f"CUSTOMER RECENT ORDERS:\n{order_lines}\n"
    )
