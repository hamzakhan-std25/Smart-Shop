import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.core.exceptions import register_exception_handlers


def create_test_app() -> FastAPI:
    test_app = FastAPI()
    register_exception_handlers(test_app)

    @test_app.get("/boom-integrity")
    async def boom_integrity():
        raise IntegrityError("INSERT INTO users ...", {}, Exception("duplicate key value"))

    @test_app.get("/boom-db")
    async def boom_db():
        raise SQLAlchemyError("SECRET SQL: SELECT password FROM users")

    @test_app.get("/boom-unknown")
    async def boom_unknown():
        raise RuntimeError("sensitive internal stack trace")

    return test_app


@pytest.mark.asyncio
async def test_integrity_error_hides_sql():
    app = create_test_app()
    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.get("/boom-integrity")

    assert res.status_code == 409
    assert "duplicate key" not in res.text
    assert "INSERT" not in res.text
    assert "detail" in res.json()


@pytest.mark.asyncio
async def test_sqlalchemy_error_hides_sql():
    app = create_test_app()
    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.get("/boom-db")

    assert res.status_code == 500
    assert "SELECT password" not in res.text
    assert res.json() == {"detail": "A database error occurred. Please try again later."}


@pytest.mark.asyncio
async def test_unhandled_error_hides_traceback():
    app = create_test_app()
    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.get("/boom-unknown")

    assert res.status_code == 500
    assert "sensitive internal" not in res.text
    assert res.json() == {"detail": "Internal server error."}