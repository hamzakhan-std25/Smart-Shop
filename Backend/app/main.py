
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql import text

from app.admin import setup_admin
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.db.database import get_db
from app.routers import ai, auth, cart, checkout_orders, products

app = FastAPI(title="AI Clothing Store API")

register_exception_handlers(app)

setup_admin(app)

app.include_router(auth.router)
app.include_router(cart.router)
app.include_router(products.router)
app.include_router(checkout_orders.router)
app.include_router(ai.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    await db.execute(text("SELECT 1"))
    pgvector_version = await db.scalar(
        text("SELECT extversion FROM pg_extension WHERE extname = 'vector'")
    )
    return {
        "status": "ok",
        "database": "connected",
        "service": "ecommerce_api",
        "pgvector": pgvector_version or "not_enabled",
    }
