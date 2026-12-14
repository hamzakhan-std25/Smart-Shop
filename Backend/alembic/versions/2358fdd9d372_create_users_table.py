"""create users table

Revision ID: 2358fdd9d372
Revises: 402b802f5508
Create Date: 2026-12-14 14:40:13.126691

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '2358fdd9d372'
down_revision: Union[str, Sequence[str], None] = '402b802f5508'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
