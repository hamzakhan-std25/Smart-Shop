"""add hnsw index on product embeddings

Revision ID: 15d2104161ab
Revises: c5d2dc995b78
Create Date: 2026-12-23 11:52:07.122930

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '15d2104161ab'
down_revision: Union[str, Sequence[str], None] = 'c5d2dc995b78'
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
