"""add hnsw index on product embeddings

Revision ID: c5d2dc995b78
Revises: d2bd40b0fa56
Create Date: 2026-12-15 17:24:02.010096

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c5d2dc995b78'
down_revision: Union[str, Sequence[str], None] = 'd2bd40b0fa56'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_products_embedding_hnsw
        ON products
        USING hnsw (embedding vector_cosine_ops)
        """
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_products_embedding_hnsw")
