"""add user events table

Revision ID: 5f871ea91d31
Revises: a04f977d5f23
Create Date: 2027-01-01 14:59:41.154433

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "5f871ea91d31"
down_revision: Union[str, Sequence[str], None] = "a04f977d5f23"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    event_type_enum = postgresql.ENUM(
        "view",
        "cart_add",
        "wishlist",
        "purchase",
        name="event_type_enum",
        create_type=False,
    )
    event_type_enum.create(op.get_bind(), checkfirst=True)

    op.create_table(
        "user_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("session_id", sa.String(length=128), nullable=True),
        sa.Column(
            "product_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_type", event_type_enum, nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )

    op.create_index(
        "ix_user_events_product_type_created",
        "user_events",
        ["product_id", "event_type", "created_at"],
    )
    op.create_index(
        "ix_user_events_user_created",
        "user_events",
        ["user_id", sa.text("created_at DESC")],
    )
    op.create_index(
        "ix_user_events_session_created",
        "user_events",
        ["session_id", sa.text("created_at DESC")],
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index("ix_user_events_session_created", table_name="user_events")
    op.drop_index("ix_user_events_user_created", table_name="user_events")
    op.drop_index("ix_user_events_product_type_created", table_name="user_events")
    op.drop_table("user_events")

    event_type_enum = postgresql.ENUM(
        "view",
        "cart_add",
        "wishlist",
        "purchase",
        name="event_type_enum",
    )
    event_type_enum.drop(op.get_bind(), checkfirst=True)