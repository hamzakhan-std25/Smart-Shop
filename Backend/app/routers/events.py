import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, status, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_optional_user   # returns User | None from auth cookie
from app.db.database import get_db
from app.models.catalog import Product
from app.models.user import User
from app.models.user_event import EventType, UserEvent

router = APIRouter(prefix="/api/v1/events", tags=["events"])


class EventCreate(BaseModel):
    product_id: uuid.UUID
    event_type: EventType
    session_id: str | None = None


@router.post("", status_code=status.HTTP_201_CREATED)
async def track_event(
    payload: EventCreate,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    if not user and not payload.session_id:
        return {"status": "ignored", "reason": "missing_identity"}

    if payload.event_type == EventType.PURCHASE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Purchase events are recorded server-side only.",
        )

    # Ensure product exists
    product_exists = await db.scalar(select(Product.id).where(Product.id == payload.product_id))
    if not product_exists:
        return {"status": "ignored", "reason": "product_not_found"}

    # Deduplicate repeat `view` events within a 20-minute window
    if payload.event_type == EventType.VIEW:
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=20)
        identity_filter = (
            UserEvent.user_id == user.id
            if user
            else UserEvent.session_id == payload.session_id
        )
        recent_view = await db.scalar(
            select(UserEvent.id).where(
                and_(
                    identity_filter,
                    UserEvent.product_id == payload.product_id,
                    UserEvent.event_type == EventType.VIEW,
                    UserEvent.created_at >= cutoff,
                )
            )
        )
        if recent_view:
            return {"status": "deduplicated"}

    event = UserEvent(
        user_id=user.id if user else None,
        session_id=payload.session_id,
        product_id=payload.product_id,
        event_type=payload.event_type,
    )
    db.add(event)
    await db.commit()
    return {"status": "recorded"}