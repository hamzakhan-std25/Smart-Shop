import uuid

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_optional_user  # returns User | None
from app.models.user import User
from app.services import recommendations as rec_service

router = APIRouter(prefix="/api/v1/recommendations", tags=["recommendations"])


def _parse_exclude_ids(raw: str | None) -> set[uuid.UUID]:
    if not raw:
        return set()
    result: set[uuid.UUID] = set()
    for part in raw.split(","):
        part = part.strip()
        if not part:
            continue
        try:
            result.add(uuid.UUID(part))
        except ValueError:
            continue
    return result


@router.get("/product/{product_id}/similar")
async def similar_products(
    product_id: uuid.UUID,
    limit: int = Query(default=8, ge=1, le=20),
    exclude: str | None = Query(default=None, description="Comma-separated product UUIDs"),
    db: AsyncSession = Depends(get_db),
):
    items = await rec_service.get_similar_products(
        db, product_id=product_id, exclude_ids=_parse_exclude_ids(exclude), limit=limit
    )
    return {"items": items}


@router.get("/product/{product_id}/together")
async def frequently_bought_together(
    product_id: uuid.UUID,
    limit: int = Query(default=4, ge=1, le=12),
    exclude: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    items = await rec_service.get_frequently_bought_together(
        db, product_id=product_id, exclude_ids=_parse_exclude_ids(exclude), limit=limit
    )
    return {"items": items}


@router.get("/trending")
async def trending(
    category_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=8, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
):
    items = await rec_service.get_trending(db, category_id=category_id, limit=limit)
    return {"items": items}


@router.get("/new-arrivals")
async def new_arrivals(
    category_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=8, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
):
    items = await rec_service.get_new_arrivals(db, category_id=category_id, limit=limit)
    return {"items": items}


@router.get("/home")
async def personalized_home(
    limit: int = Query(default=8, ge=1, le=20),
    session_id: str | None = Query(default=None),
    x_session_id: str | None = Header(default=None),
    exclude: str | None = Query(default=None),
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    items = await rec_service.get_personalized_home(
        db,
        user_id=user.id if user else None,
        session_id=session_id or x_session_id,
        exclude_ids=_parse_exclude_ids(exclude),
        limit=limit,
    )
    return {"items": items}


@router.get("/cart")
async def cart_cross_sell(
    product_ids: str | None = Query(default=None, description="Comma-separated cart product UUIDs"),
    limit: int = Query(default=4, ge=1, le=12),
    db: AsyncSession = Depends(get_db),
):
    ids = list(_parse_exclude_ids(product_ids))
    items = await rec_service.get_cart_cross_sell(db, cart_product_ids=ids, limit=limit)
    return {"items": items}