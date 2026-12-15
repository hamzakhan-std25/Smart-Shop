import uuid
from decimal import Decimal
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.routers.cart import _serialize_cart


@pytest.mark.asyncio
async def test_products_rejects_invalid_sort():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/products?sort=invalid_field")
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_cart_requires_authentication():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/cart")
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_cart_merge_requires_authentication():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/cart/merge",
            json={"items": [{"variant_id": str(uuid.uuid4()), "quantity": 1}]},
        )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_cart_validate_rejects_zero_quantity():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/cart/validate",
            json={"items": [{"variant_id": str(uuid.uuid4()), "quantity": 0}]},
        )
    assert res.status_code == 422


def test_serialize_cart_calculates_totals_accurately():
    fake_product = SimpleNamespace(title="Classic Tee", slug="classic-tee")
    fake_variant = SimpleNamespace(
        id=uuid.uuid4(),
        product=fake_product,
        size="L",
        color="Black",
        price=Decimal("25.50"),
        stock_quantity=10,
        image_url=None,
    )
    fake_item = SimpleNamespace(id=uuid.uuid4(), variant=fake_variant, quantity=3)
    fake_cart = SimpleNamespace(items=[fake_item])

    result = _serialize_cart(fake_cart)
    assert result.total_items == 3
    assert result.subtotal == Decimal("76.50")
    assert result.items[0].line_total == Decimal("76.50")