import math
from decimal import Decimal
from typing import Literal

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

router = APIRouter(prefix="/api/v1", tags=["catalog"])


@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(Category).order_by(Category.name))
    return list(result.all())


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
    # Aggregate variant price & stock per product
    variant_stats = (
        select(
            ProductVariant.product_id.label("product_id"),
            func.min(ProductVariant.price).label("min_price"),
            func.coalesce(func.sum(ProductVariant.stock_quantity), 0).label("total_stock"),
        )
        .group_by(ProductVariant.product_id)
        .subquery()
    )

    stmt = (
        select(Product, variant_stats.c.min_price, variant_stats.c.total_stock)
        .join(Category, Product.category_id == Category.id)
        .outerjoin(variant_stats, Product.id == variant_stats.c.product_id)
        .options(selectinload(Product.category), selectinload(Product.variants))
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

    # Total count before pagination
    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await db.scalar(count_stmt)) or 0

    # Sorting
    if sort == "price_asc":
        stmt = stmt.order_by(asc(variant_stats.c.min_price).nulls_last())
    elif sort == "price_desc":
        stmt = stmt.order_by(desc(variant_stats.c.min_price).nulls_last())
    else:
        stmt = stmt.order_by(desc(Product.id))

    stmt = stmt.offset((page - 1) * limit).limit(limit)
    rows = (await db.execute(stmt)).all()

    items: list[ProductListItem] = []
    for product, p_min_price, total_stock in rows:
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


@router.get("/products/{slug}", response_model=ProductDetailOut)
async def get_product_detail(slug: str, db: AsyncSession = Depends(get_db)):
    stmt = (
        select(Product)
        .where(Product.slug == slug)
        .options(selectinload(Product.category), selectinload(Product.variants))
    )
    product = await db.scalar(stmt)
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found.",
        )
    return product