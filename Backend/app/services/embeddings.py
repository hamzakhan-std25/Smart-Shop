import asyncio
import logging
import uuid

from google import genai
from google.genai import types
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.catalog import Product

logger = logging.getLogger(__name__)


def build_product_embedding_text(product: Product) -> str:
    category_name = product.category.name if product.category else ""
    variant_bits = ", ".join(
        f"{v.color} {v.size} (${v.price})" for v in (product.variants or [])
    )
    return (
        f"Title: {product.title}. "
        f"Category: {category_name}. "
        f"Description: {product.description}. "
        f"Variants: {variant_bits}"
    ).strip()


def generate_embedding_sync(text: str, task_type: str = "RETRIEVAL_DOCUMENT") -> list[float] | None:
    if not settings.GEMINI_API_KEY:
        logger.warning("GEMINI_API_KEY not set; skipping embedding generation.")
        return None

    client = genai.Client(api_key=settings.GEMINI_API_KEY)
    response = client.models.embed_content(
        model="gemini-embedding-001",
        contents=text,
        config=types.EmbedContentConfig(
            task_type=task_type,
            output_dimensionality=768,
        ),
    )
    if not response.embeddings:
        return None
    return list(response.embeddings[0].values)


async def generate_embedding(text: str, task_type: str = "RETRIEVAL_DOCUMENT") -> list[float] | None:
    return await asyncio.to_thread(generate_embedding_sync, text, task_type)


async def refresh_product_embedding(product_id: uuid.UUID) -> None:
    """Background task to compute and persist a product's 768-d embedding."""
    try:
        async with AsyncSessionLocal() as db:
            product = await db.scalar(
                select(Product)
                .where(Product.id == product_id)
                .options(selectinload(Product.category), selectinload(Product.variants))
            )
            if not product:
                return

            text_blob = build_product_embedding_text(product)
            vector = await generate_embedding(text_blob, task_type="RETRIEVAL_DOCUMENT")
            if vector:
                product.embedding = vector
                await db.commit()
    except Exception:
        logger.exception("Failed to refresh embedding for product %s", product_id)