import uuid
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    description: str | None = None

    model_config = ConfigDict(from_attributes=True)


class ProductVariantOut(BaseModel):
    id: uuid.UUID
    sku: str
    size: str
    color: str
    price: Decimal
    stock_quantity: int
    image_url: str | None = None

    model_config = ConfigDict(from_attributes=True)


class ProductListItem(BaseModel):
    id: uuid.UUID
    title: str
    slug: str
    is_featured: bool
    category: CategoryOut
    min_price: Decimal | None = None
    in_stock: bool
    primary_image: str | None = None
    hover_image: str | None = None


class PaginatedProducts(BaseModel):
    items: list[ProductListItem]
    total: int
    page: int
    limit: int
    pages: int


class ProductDetailOut(BaseModel):
    id: uuid.UUID
    title: str
    slug: str
    description: str
    is_featured: bool
    category: CategoryOut
    variants: list[ProductVariantOut]

    model_config = ConfigDict(from_attributes=True)