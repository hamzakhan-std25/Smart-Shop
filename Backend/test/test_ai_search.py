import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.routers.products import reciprocal_rank_fusion
from app.services.rag_service import build_system_prompt


def test_reciprocal_rank_fusion_orders_overlap_first():
    kw = ["p1", "p2", "p3"]
    vec = ["p2", "p4", "p1"]
    fused = reciprocal_rank_fusion(kw, vec)
    assert fused[0] in ("p1", "p2")
    assert set(fused) == {"p1", "p2", "p3", "p4"}


def test_build_system_prompt_includes_products_and_orders():
    products = [
        {
            "title": "Alpine Shell",
            "slug": "alpine-shell",
            "category": "Outerwear",
            "min_price": 145.0,
            "in_stock": True,
            "description": "Waterproof jacket",
            "variants": ["Black/L ($145.00, stock: 5)"],
        }
    ]
    orders = [
        {
            "order_id": "1234ABCD",
            "status": "paid",
            "total": 145.0,
            "items": ["Alpine Shell (Black / L) x1"],
        }
    ]
    prompt = build_system_prompt(products, orders)
    assert "Alpine Shell" in prompt
    assert "1234ABCD" in prompt
    assert "PAID" in prompt


@pytest.mark.asyncio
async def test_ai_chat_rejects_empty_message():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post("/api/v1/ai/chat", json={"message": ""})
    assert res.status_code == 422


    from unittest.mock import AsyncMock, patch
import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app
from unittest.mock import AsyncMock, patch
import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app


@pytest.mark.asyncio
async def test_chat_stream_emits_sse_events():
    fake_products = [
        {
            "id": "p1",
            "title": "Alpine Shell",
            "slug": "alpine-shell",
            "category": "Outerwear",
            "min_price": 145.0,
            "in_stock": True,
            "primary_image": None,
            "description": "Waterproof shell",
            "variants": ["Black/L ($145.00, stock: 5)"],
        }
    ]
    with patch(
        "app.routers.ai.retrieve_relevant_products",
        new=AsyncMock(return_value=fake_products),
    ), patch("app.routers.ai.settings.GEMINI_API_KEY", ""):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res = await client.post("/api/v1/chat/stream", json={"message": "Need a jacket"})

    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    assert "event: products" in res.text
    assert "event: done" in res.text


@pytest.mark.asyncio
async def test_hybrid_search_requires_query():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/products/search")
    assert res.status_code == 422
