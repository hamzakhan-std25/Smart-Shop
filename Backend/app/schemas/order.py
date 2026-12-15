import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.order import OrderStatus


class CheckoutRequest(BaseModel):
    shipping_address: str = Field(..., min_length=10, max_length=500)
    payment_provider: Literal["stripe", "jazzcash", "easypaisa"] = "stripe"


class OrderItemOut(BaseModel):
    id: uuid.UUID
    variant_id: uuid.UUID | None
    product_title: str
    variant_label: str
    sku: str
    unit_price: Decimal
    quantity: int

    model_config = ConfigDict(from_attributes=True)


class OrderOut(BaseModel):
    id: uuid.UUID
    status: OrderStatus
    total_amount: Decimal
    shipping_address: str
    payment_provider: str
    payment_reference: str | None
    expires_at: datetime
    created_at: datetime
    items: list[OrderItemOut]

    model_config = ConfigDict(from_attributes=True)


class CheckoutResponse(BaseModel):
    order: OrderOut
    checkout_url: str