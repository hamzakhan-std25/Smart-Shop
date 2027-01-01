import math
import uuid

from Backend.app.schemas import user
import pytest
from sqlalchemy import select 
from sqlalchemy.ext.asyncio import AsyncSession
from httpx import ASGITransport, AsyncClient
from app.core.database import AsyncSessionLocal
from app.main import app

from app.models.catalog import Category, Product, ProductVariant
from app.models.user import User
from app.models.user_event import EventType, UserEvent
from app.routers.auth import _merge_guest_events
from app.services.recommendations import (
    _CACHE,
    _normalize_vector,
    get_cart_cross_sell,
    get_personalized_home,
    get_trending,
)


@pytest.fixture(autouse=True)
def clear_rec_cache():
    """Ensure short-TTL cache does not leak between tests."""
    _CACHE.clear()
    yield
    _CACHE.clear()



@pytest.fixture
async def db():
    async with AsyncSessionLocal() as session:
        yield session
        await session.rollback()


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.fixture
async def test_user(db: AsyncSession):
    from app.core.security import hash_password
    from app.models.user import UserRole

    user = User(
        full_name="Rec Test User",
        email=f"rectest-{uuid.uuid4().hex[:8]}@smartshop.demo",
        hashed_password=hash_password("Test1234!"),
        role=UserRole.CUSTOMER,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    yield user


def test_normalize_vector_unit_length_and_zero_guard():
    vec = _normalize_vector([3.0, 4.0])
    assert vec is not None
    assert math.isclose(math.sqrt(sum(v * v for v in vec)), 1.0, rel_tol=1e-6)
    assert math.isclose(vec[0], 0.6, rel_tol=1e-6)
    assert math.isclose(vec[1], 0.8, rel_tol=1e-6)

    # Zero vector must safely return None instead of dividing by zero
    assert _normalize_vector([0.0, 0.0, 0.0]) is None


@pytest.mark.asyncio
async def test_cold_start_and_out_of_stock_exclusion(db: AsyncSession):
    cat = Category(name="Outerwear", slug=f"outerwear-{uuid.uuid4().hex[:6]}")
    db.add(cat)
    await db.flush()

    in_stock_prod = Product(
        title="Active In-Stock Shell",
        slug=f"in-stock-shell-{uuid.uuid4().hex[:6]}",
        description="Waterproof shell jacket",
        category_id=cat.id,
        is_featured=True,
        is_active=True,
        embedding=None,  # verify NULL embedding safety
    )
    out_of_stock_prod = Product(
        title="Sold Out Shell",
        slug=f"sold-out-shell-{uuid.uuid4().hex[:6]}",
        description="No stock available",
        category_id=cat.id,
        is_featured=True,
        is_active=True,
        embedding=None,
    )
    inactive_prod = Product(
        title="Hidden Inactive Shell",
        slug=f"inactive-shell-{uuid.uuid4().hex[:6]}",
        description="Soft disabled",
        category_id=cat.id,
        is_featured=True,
        is_active=False,
        embedding=None,
    )
    db.add_all([in_stock_prod, out_of_stock_prod, inactive_prod])
    await db.flush()

    db.add_all(
        [
            ProductVariant(
                product_id=in_stock_prod.id,
                sku=f"IN-{uuid.uuid4().hex[:6]}",
                size="M",
                color="Black",
                price=120.00,
                stock_quantity=5,
            ),
            ProductVariant(
                product_id=out_of_stock_prod.id,
                sku=f"OOS-{uuid.uuid4().hex[:6]}",
                size="M",
                color="Black",
                price=120.00,
                stock_quantity=0,
            ),
            ProductVariant(
                product_id=inactive_prod.id,
                sku=f"HID-{uuid.uuid4().hex[:6]}",
                size="M",
                color="Black",
                price=120.00,
                stock_quantity=10,
            ),
        ]
    )
    await db.commit()

    # Cold start: zero UserEvent rows -> falls back to featured/new trending
    trending_items = await get_trending(db, limit=10)
    ids = {item["id"] for item in trending_items}
    assert str(in_stock_prod.id) in ids
    assert str(out_of_stock_prod.id) not in ids
    assert str(inactive_prod.id) not in ids

    # Personalized home with no user/session or NULL embeddings -> safe fallback to trending
    home_items = await get_personalized_home(db, user_id=None, session_id=None, limit=10)
    home_ids = {item["id"] for item in home_items}
    assert str(in_stock_prod.id) in home_ids
    assert str(out_of_stock_prod.id) not in home_ids


@pytest.mark.asyncio
async def test_cart_cross_sell_excludes_cart_items(db: AsyncSession):
    cat = Category(name="Hoodies", slug=f"hoodies-{uuid.uuid4().hex[:6]}")
    db.add(cat)
    await db.flush()

    p1 = Product(
        title="Anchor Hoodie",
        slug=f"anchor-hoodie-{uuid.uuid4().hex[:6]}",
        description="Heavyweight hoodie",
        category_id=cat.id,
        is_active=True,
    )
    p2 = Product(
        title="Companion Cap",
        slug=f"companion-cap-{uuid.uuid4().hex[:6]}",
        description="Everyday cap",
        category_id=cat.id,
        is_active=True,
    )
    db.add_all([p1, p2])
    await db.flush()

    db.add_all(
        [
            ProductVariant(
                product_id=p1.id,
                sku=f"P1-{uuid.uuid4().hex[:6]}",
                size="L",
                color="Charcoal",
                price=80.00,
                stock_quantity=4,
            ),
            ProductVariant(
                product_id=p2.id,
                sku=f"P2-{uuid.uuid4().hex[:6]}",
                size="OS",
                color="Black",
                price=30.00,
                stock_quantity=10,
            ),
        ]
    )
    await db.commit()

    cross_sell = await get_cart_cross_sell(db, cart_product_ids=[p1.id], limit=4)
    returned_ids = {item["id"] for item in cross_sell}
    assert str(p1.id) not in returned_ids
    assert str(p2.id) in returned_ids
    assert all(item["reason"] == "cross_sell" for item in cross_sell)


@pytest.mark.asyncio
async def test_view_deduplication_and_session_merge(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    cat = Category(name="Accessories", slug=f"acc-{uuid.uuid4().hex[:6]}")
    db.add(cat)
    await db.flush()
    prod = Product(
        title="Trail Bottle",
        slug=f"trail-bottle-{uuid.uuid4().hex[:6]}",
        description="Insulated bottle",
        category_id=cat.id,
        is_active=True,
    )
    db.add(prod)
    await db.commit()

    guest_session = f"guest-{uuid.uuid4().hex}"

    # 1. First view should be recorded
    res1 = await client.post(
        "/api/v1/events",
        json={
            "product_id": str(prod.id),
            "event_type": "view",
            "session_id": guest_session,
        },
    )
    assert res1.status_code == 201
    assert res1.json()["status"] == "recorded"

    # 2. Immediate repeat view should be deduplicated
    res2 = await client.post(
        "/api/v1/events",
        json={
            "product_id": str(prod.id),
            "event_type": "view",
            "session_id": guest_session,
        },
    )
    assert res2.status_code == 201
    assert res2.json()["status"] == "deduplicated"

    # 3. Guest-to-user merge backfills user_id on existing guest events
    await _merge_guest_events(db, user_id=test_user.id, session_id=guest_session)
    events = (
        await db.scalars(
            select(UserEvent).where(UserEvent.session_id == guest_session)
        )
    ).all()
    assert len(events) == 1
    assert events[0].user_id == test_user.id
    assert events[0].event_type == EventType.VIEW




@pytest.mark.asyncio
async def test_public_endpoint_rejects_purchase_event(
    client: AsyncClient, db: AsyncSession
):
    cat = Category(name="TestCat", slug=f"testcat-{uuid.uuid4().hex[:6]}")
    db.add(cat)
    await db.flush()
    prod = Product(
        title="Protected Item",
        slug=f"protected-{uuid.uuid4().hex[:6]}",
        description="Cannot fabricate purchase",
        category_id=cat.id,
        is_active=True,
    )
    db.add(prod)
    await db.commit()

    res = await client.post(
        "/api/v1/events",
        json={
            "product_id": str(prod.id),
            "event_type": "purchase",
            "session_id": f"guest-{uuid.uuid4().hex}",
        },
    )
    assert res.status_code == 403