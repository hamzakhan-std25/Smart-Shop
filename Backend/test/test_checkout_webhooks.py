import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.models.catalog import ProductVariant
from app.routers.checkout_orders import compute_local_hmac


@pytest.mark.asyncio
async def test_stripe_webhook_rejects_missing_signature():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post("/api/v1/webhooks/stripe", content=b"{}")
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_local_webhook_rejects_invalid_hmac():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/webhooks/local-payment",
            headers={"X-Local-Signature": "forged-signature"},
            json={"order_id": str(uuid.uuid4()), "status": "PAID"},
        )
    assert res.status_code == 401


def test_local_hmac_is_deterministic():
    oid = str(uuid.uuid4())
    assert compute_local_hmac(oid, "PAID") == compute_local_hmac(oid, "PAID")
    assert compute_local_hmac(oid, "PAID") != compute_local_hmac(oid, "FAILED")


def test_variant_lock_query_emits_for_update():
    stmt = (
        select(ProductVariant)
        .where(ProductVariant.id.in_([uuid.uuid4()]))
        .order_by(ProductVariant.id)
        .with_for_update()
    )
    assert "FOR UPDATE" in str(stmt)