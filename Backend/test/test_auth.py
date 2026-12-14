import uuid
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.dependencies import get_current_user, require_admin
from app.main import app
from app.models.user import User, UserRole


def _make_user(role: UserRole) -> User:
    return User(
        id=uuid.uuid4(),
        full_name="Test User",
        email="test@example.com",
        hashed_password="hashed-value",
        role=role,
        is_active=True,
        created_at=datetime.now(UTC),
    )


@pytest.mark.asyncio
async def test_me_requires_authentication():
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        res = await client.get("/api/v1/auth/me")
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_me_returns_current_user():
    fake_user = _make_user(UserRole.CUSTOMER)
    app.dependency_overrides[get_current_user] = lambda: fake_user
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            res = await client.get("/api/v1/auth/me")
        assert res.status_code == 200
        assert res.json()["email"] == "test@example.com"
        assert res.json()["role"] == "customer"
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_require_admin_blocks_customer():
    customer = _make_user(UserRole.CUSTOMER)
    with pytest.raises(Exception) as exc_info:
        await require_admin(current_user=customer)
    assert getattr(exc_info.value, "status_code", None) == 403


@pytest.mark.asyncio
async def test_require_admin_allows_admin():
    admin = _make_user(UserRole.ADMIN)
    result = await require_admin(current_user=admin)
    assert result.role == UserRole.ADMIN