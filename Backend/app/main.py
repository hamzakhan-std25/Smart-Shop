
from time import perf_counter

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql import text

from app.admin import setup_admin
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.db.database import get_db
from app.routers import ai, auth, cart, checkout_orders, products, events, recommendations

app = FastAPI(title="AI Clothing Store API")

register_exception_handlers(app)
setup_admin(app)

app.include_router(auth.router)
app.include_router(cart.router)
app.include_router(products.router)
app.include_router(checkout_orders.router)
app.include_router(ai.router)
app.include_router(events.router)
app.include_router(recommendations.router)


# 1. Defined FIRST -> Inner layer (runs after CORS)
@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    start_time = perf_counter()
    response = await call_next(request)
    process_time = perf_counter() - start_time
    response.headers["X-Process-Time"] = f"{process_time:.4f}s"
    return response

# Check the X-Process-Time header in your browser's DevTools Network tab:
# • If the first request takes ~3–15s and the second immediate request takes ~0.1s, the bottleneck is cold starts (host + Neon waking up).
# • If the first request takes ~0.1s and the second request takes ~0.1s, the bottleneck is likely due to the application code or database queries.
# • If every request takes >0.5s, the bottleneck is region mismatch, missing indexes, or N+1 queries.


# 2. Added LAST -> Outermost layer (intercepts OPTIONS requests first)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=3600,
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
