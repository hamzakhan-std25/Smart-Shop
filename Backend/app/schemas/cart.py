import uuid
from decimal import Decimal

from pydantic import BaseModel, Field


class CartItemInput(BaseModel):
    variant_id: uuid.UUID
    quantity: int = Field(..., ge=1, le=50)


class CartItemUpdate(BaseModel):
    quantity: int = Field(..., ge=1, le=50)


class CartMergeRequest(BaseModel):
    items: list[CartItemInput]


class CartItemOut(BaseModel):
    id: uuid.UUID
    variant_id: uuid.UUID
    product_title: str
    product_slug: str
    size: str
    color: str
    unit_price: Decimal
    quantity: int
    available_stock: int
    image_url: str | None = None
    line_total: Decimal


class CartOut(BaseModel):
    items: list[CartItemOut]
    total_items: int
    subtotal: Decimal


class StockValidationItem(BaseModel):
    variant_id: uuid.UUID
    requested: int
    available: int
    valid: bool


class CartValidateResponse(BaseModel):
    is_valid: bool
    results: list[StockValidationItem]