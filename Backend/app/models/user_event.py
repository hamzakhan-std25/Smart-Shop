import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class EventType(str, enum.Enum):
    VIEW = "view"
    CART_ADD = "cart_add"
    WISHLIST = "wishlist"
    PURCHASE = "purchase"


EVENT_WEIGHTS: dict[EventType, int] = {
    EventType.PURCHASE: 5,
    EventType.WISHLIST: 4,
    EventType.CART_ADD: 3,
    EventType.VIEW: 1,
}


class UserEvent(Base):
    __tablename__ = "user_events"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    session_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), nullable=False
    )
    event_type: Mapped[EventType] = mapped_column(
        Enum(EventType, name="event_type_enum", values_callable=lambda e: [i.value for i in e]),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("ix_user_events_product_type_created", "product_id", "event_type", "created_at"),
        Index("ix_user_events_user_created", "user_id", created_at.desc()),
        Index("ix_user_events_session_created", "session_id", created_at.desc()),
    )