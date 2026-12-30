import math
from decimal import Decimal
from typing import Literal
from cachetools import TTLCache

from sqlalchemy.orm import joinedload, load_only, selectinload, defer
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.models.catalog import Category, Product, ProductVariant
from app.schemas.catalog import (
    CategoryOut,
    PaginatedProducts,
    ProductDetailOut,
    ProductListItem,
)
from app.services.embeddings import generate_embedding

router = APIRouter(prefix="/api/v1", tags=["catalog"])

# Cache serialized categories in RAM for 10 minutes (600 seconds)
categories_cache: TTLCache = TTLCache(maxsize=5, ttl=600)

# Cache individual product details in RAM for 5 minutes (300s)
product_detail_cache: TTLCache = TTLCache(maxsize=200, ttl=300)

def reciprocal_rank_fusion(
    keyword_ids: list,
    vector_ids: list,
    k: int = 60,
) -> list:
    scores: dict = {}
    for rank, pid in enumerate(keyword_ids, start=1):
        scores[pid] = scores.get(pid, 0.0) + 1.0 / (k + rank)
    for rank, pid in enumerate(vector_ids, start=1):
        scores[pid] = scores.get(pid, 0.0) + 1.0 / (k + rank)
    return sorted(scores.keys(), key=lambda pid: scores[pid], reverse=True)


@router.get("/products/search", response_model=list[ProductListItem])
async def hybrid_search_products(
    q: str = Query(..., min_length=1, max_length=200),
    limit: int = Query(default=8, ge=1, le=25),
    db: AsyncSession = Depends(get_db),
):
    # 1. Keyword search (full-text + ILIKE fallback)
    kw_stmt = (
        select(Product.id)
        .where(
            Product.title.ilike(f"%{q}%") | Product.description.ilike(f"%{q}%")
        )
        .limit(25)
    )
    keyword_ids = list((await db.scalars(kw_stmt)).all())

    # 2. Vector semantic search
    vector_ids: list = []
    query_vec = await generate_embedding(q, task_type="RETRIEVAL_QUERY")
    if query_vec is not None:
        vec_stmt = (
            select(Product.id)
            .where(Product.embedding.is_not(None))
            .order_by(Product.embedding.cosine_distance(query_vec))
            .limit(25)
        )
        vector_ids = list((await db.scalars(vec_stmt)).all())

    # 3. Fuse rankings via RRF
    fused_ids = reciprocal_rank_fusion(keyword_ids, vector_ids)[:limit]
    if not fused_ids:
        return []

    products_stmt = (
        select(Product)
        .where(Product.id.in_(fused_ids))
        .options(selectinload(Product.category), selectinload(Product.variants))
    )
    product_map = {p.id: p for p in (await db.scalars(products_stmt)).all()}

    results: list[ProductListItem] = []
    for pid in fused_ids:
        product = product_map.get(pid)
        if not product:
            continue
        prices = [v.price for v in product.variants]
        total_stock = sum(v.stock_quantity for v in product.variants)
        images = [v.image_url for v in product.variants if v.image_url]
        results.append(
            ProductListItem(
                id=product.id,
                title=product.title,
                slug=product.slug,
                is_featured=product.is_featured,
                category=CategoryOut.model_validate(product.category),
                min_price=min(prices) if prices else None,
                in_stock=total_stock > 0,
                primary_image=images[0] if len(images) > 0 else None,
                hover_image=images[1] if len(images) > 1 else None,
            )
        )
    return results



@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(db: AsyncSession = Depends(get_db)):
    if "all" in categories_cache:
        return categories_cache["all"]

    result = await db.scalars(select(Category).order_by(Category.name))
    categories = [CategoryOut.model_validate(cat) for cat in result.all()]

    categories_cache["all"] = categories
    return categories


# @router.get("/products", response_model=PaginatedProducts)
# async def list_products(
#     category: str | None = Query(default=None, description="Category slug"),
#     featured: bool | None = Query(default=None),
#     min_price: Decimal | None = Query(default=None, ge=0),
#     max_price: Decimal | None = Query(default=None, ge=0),
#     in_stock: bool | None = Query(default=None),
#     sort: Literal["newest", "price_asc", "price_desc"] = Query(default="newest"),
#     page: int = Query(default=1, ge=1),
#     limit: int = Query(default=12, ge=1, le=50),
#     db: AsyncSession = Depends(get_db),
# ):
#     # Aggregate variant price & stock per product
#     variant_stats = (
#         select(
#             ProductVariant.product_id.label("product_id"),
#             func.min(ProductVariant.price).label("min_price"),
#             func.coalesce(func.sum(ProductVariant.stock_quantity), 0).label("total_stock"),
#         )
#         .group_by(ProductVariant.product_id)
#         .subquery()
#     )

#     stmt = (
#         select(Product, variant_stats.c.min_price, variant_stats.c.total_stock)
#         .join(Category, Product.category_id == Category.id)
#         .outerjoin(variant_stats, Product.id == variant_stats.c.product_id)
#         .options(selectinload(Product.category), selectinload(Product.variants))
#     )

#     if category:
#         stmt = stmt.where(Category.slug == category)
#     if featured is not None:
#         stmt = stmt.where(Product.is_featured == featured)
#     if min_price is not None:
#         stmt = stmt.where(variant_stats.c.min_price >= min_price)
#     if max_price is not None:
#         stmt = stmt.where(variant_stats.c.min_price <= max_price)
#     if in_stock:
#         stmt = stmt.where(variant_stats.c.total_stock > 0)

#     # Total count before pagination
#     count_stmt = select(func.count()).select_from(stmt.subquery())
#     total = (await db.scalar(count_stmt)) or 0

#     # Sorting
#     if sort == "price_asc":
#         stmt = stmt.order_by(asc(variant_stats.c.min_price).nulls_last())
#     elif sort == "price_desc":
#         stmt = stmt.order_by(desc(variant_stats.c.min_price).nulls_last())
#     else:
#         stmt = stmt.order_by(desc(Product.id))

#     stmt = stmt.offset((page - 1) * limit).limit(limit)
#     rows = (await db.execute(stmt)).all()

#     items: list[ProductListItem] = []
#     for product, p_min_price, total_stock in rows:
#         images = [v.image_url for v in product.variants if v.image_url]
#         items.append(
#             ProductListItem(
#                 id=product.id,
#                 title=product.title,
#                 slug=product.slug,
#                 is_featured=product.is_featured,
#                 category=CategoryOut.model_validate(product.category),
#                 min_price=p_min_price,
#                 in_stock=(total_stock or 0) > 0,
#                 primary_image=images[0] if len(images) > 0 else None,
#                 hover_image=images[1] if len(images) > 1 else None,
#             )
#         )

#     return PaginatedProducts(
#         items=items,
#         total=total,
#         page=page,
#         limit=limit,
#         pages=max(1, math.ceil(total / limit)),
#     )


@router.get("/products", response_model=PaginatedProducts)
async def list_products(
    category: str | None = Query(default=None, description="Category slug"),
    featured: bool | None = Query(default=None),
    min_price: Decimal | None = Query(default=None, ge=0),
    max_price: Decimal | None = Query(default=None, ge=0),
    in_stock: bool | None = Query(default=None),
    sort: Literal["newest", "price_asc", "price_desc"] = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=12, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    # 1. Aggregate variant stats
    variant_stats = (
        select(
            ProductVariant.product_id.label("product_id"),
            func.min(ProductVariant.price).label("min_price"),
            func.coalesce(func.sum(ProductVariant.stock_quantity), 0).label("total_stock"),
        )
        .group_by(ProductVariant.product_id)
        .subquery()
    )

    # 2. Single query: fetch only needed Product columns + total count via window function
    stmt = (
        select(
            Product,
            variant_stats.c.min_price,
            variant_stats.c.total_stock,
            func.count(Product.id).over().label("total_count"),
        )
        .join(Category, Product.category_id == Category.id)
        .outerjoin(variant_stats, Product.id == variant_stats.c.product_id)
        .options(
            # Skip heavy columns like embedding/description!
            load_only(Product.id, Product.title, Product.slug, Product.is_featured, Product.category_id),
            # Fetch category in the SAME SQL JOIN (0 extra queries)
            joinedload(Product.category),
            # Fetch ONLY image_url from variants
            selectinload(Product.variants).load_only(ProductVariant.id, ProductVariant.image_url),
        )
    )

    if category:
        stmt = stmt.where(Category.slug == category)
    if featured is not None:
        stmt = stmt.where(Product.is_featured == featured)
    if min_price is not None:
        stmt = stmt.where(variant_stats.c.min_price >= min_price)
    if max_price is not None:
        stmt = stmt.where(variant_stats.c.min_price <= max_price)
    if in_stock:
        stmt = stmt.where(variant_stats.c.total_stock > 0)

    if sort == "price_asc":
        stmt = stmt.order_by(asc(variant_stats.c.min_price).nulls_last())
    elif sort == "price_desc":
        stmt = stmt.order_by(desc(variant_stats.c.min_price).nulls_last())
    else:
        stmt = stmt.order_by(desc(Product.id))

    stmt = stmt.offset((page - 1) * limit).limit(limit)
    rows = (await db.execute(stmt)).all()

    total = rows[0].total_count if rows else 0

    items: list[ProductListItem] = []
    for product, p_min_price, total_stock, _ in rows:
        images = [v.image_url for v in product.variants if v.image_url]
        items.append(
            ProductListItem(
                id=product.id,
                title=product.title,
                slug=product.slug,
                is_featured=product.is_featured,
                category=CategoryOut.model_validate(product.category),
                min_price=p_min_price,
                in_stock=(total_stock or 0) > 0,
                primary_image=images[0] if len(images) > 0 else None,
                hover_image=images[1] if len(images) > 1 else None,
            )
        )

    return PaginatedProducts(
        items=items,
        total=total,
        page=page,
        limit=limit,
        pages=max(1, math.ceil(total / limit)),
    )



# @router.get("/products/{slug}", 
#             response_model=ProductDetailOut 
#             )
# async def get_product_detail(slug: str, db: AsyncSession = Depends(get_db)):
#     stmt = (
#         select(Product)
#         .where(Product.slug == slug)
#         .options(selectinload(Product.category), selectinload(Product.variants))
#     )
#     product = await db.scalar(stmt)
#     if not product:
#         raise HTTPException(
#             status_code=status.HTTP_404_NOT_FOUND,
#             detail="Product not found.",
#         )
#     return product




@router.get("/products/{slug}", response_model=ProductDetailOut)
async def get_product_detail(slug: str, db: AsyncSession = Depends(get_db)):
    if slug in product_detail_cache:
        return product_detail_cache[slug]

    stmt = (
        select(Product)
        .where(Product.slug == slug)
        .options(
            defer(Product.embedding),  # Skip heavy 384-dim pgvector array!
            joinedload(Product.category),
            joinedload(Product.variants),
        )
    )
    # .unique() is required when using joinedload() on a one-to-many relationship (variants)
    product = (await db.scalars(stmt)).unique().first()

    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    detail = ProductDetailOut.model_validate(product)
    product_detail_cache[slug] = detail
    return detail
