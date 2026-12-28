import asyncio
import sys
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models.catalog import Category, Product, ProductVariant
from app.models.user import User, UserRole
from app.services.embeddings import refresh_product_embedding


async def seed() -> None:
    async with AsyncSessionLocal() as db:
        # 1. Demo Users
        for email, name, pw, role in [
            ("admin@smartshop.demo", "Demo Admin", "Admin1234!", UserRole.ADMIN),
            ("demo@smartshop.demo", "Demo Shopper", "Demo1234!", UserRole.CUSTOMER),
        ]:
            exists = await db.scalar(select(User).where(User.email == email))
            if not exists:
                db.add(
                    User(
                        full_name=name,
                        email=email,
                        hashed_password=hash_password(pw),
                        role=role,
                    )
                )

        # 2. Categories
        categories_data = [
            ("Outerwear", "outerwear", "Weather-resistant jackets, coats, and layering pieces."),
            ("Hoodies & Sweatshirts", "hoodies", "Heavyweight fleece hoodies and crewneck pullovers."),
            ("Everyday Tees", "tees", "Breathable organic cotton tees for daily wear."),
        ]
        cat_map: dict[str, Category] = {}
        for name, slug, desc in categories_data:
            cat = await db.scalar(select(Category).where(Category.slug == slug))
            if not cat:
                cat = Category(name=name, slug=slug, description=desc)
                db.add(cat)
                await db.flush()
            cat_map[slug] = cat

        # 3. Products & Variants
        catalog_items = [
            {
                "title": "Alpine Technical Shell Jacket",
                "slug": "alpine-technical-shell-jacket",
                "category": "outerwear",
                "featured": True,
                "description": "Windproof, water-repellent breathable shell built for rainy commutes and cold mountain trails.",
                "variants": [
                    ("SHL-BLK-M", "M", "Obsidian Black", Decimal("145.00"), 12),
                    ("SHL-BLK-L", "L", "Obsidian Black", Decimal("145.00"), 8),
                    ("SHL-OLV-L", "L", "Forest Olive", Decimal("145.00"), 6),
                ],
            },
            {
                "title": "Heavyweight 480gsm Boxy Hoodie",
                "slug": "heavyweight-boxy-hoodie",
                "category": "hoodies",
                "featured": True,
                "description": "Ultra-soft brushed French terry fleece hoodie with drop shoulders for cozy winter layering.",
                "variants": [
                    ("HD-CHR-M", "M", "Charcoal", Decimal("78.00"), 15),
                    ("HD-CHR-L", "L", "Charcoal", Decimal("78.00"), 10),
                    ("HD-CRM-M", "M", "Oatmeal Cream", Decimal("78.00"), 9),
                ],
            },
            {
                "title": "Supima Relaxed Crewneck Tee",
                "slug": "supima-relaxed-crewneck-tee",
                "category": "tees",
                "featured": True,
                "description": "Lightweight breathable 220gsm Supima cotton t-shirt ideal for warm weather and gym-to-street wear.",
                "variants": [
                    ("TEE-WHT-M", "M", "Optic White", Decimal("34.00"), 25),
                    ("TEE-NVY-L", "L", "Midnight Navy", Decimal("34.00"), 18),
                ],
            },
        ]

        created_ids = []
        for item in catalog_items:
            prod = await db.scalar(select(Product).where(Product.slug == item["slug"]))
            if not prod:
                prod = Product(
                    title=item["title"],
                    slug=item["slug"],
                    description=item["description"],
                    category_id=cat_map[item["category"]].id,
                    is_featured=item["featured"],
                )
                db.add(prod)
                await db.flush()
                for sku, size, color, price, stock in item["variants"]:
                    db.add(
                        ProductVariant(
                            product_id=prod.id,
                            sku=sku,
                            size=size,
                            color=color,
                            price=price,
                            stock_quantity=stock,
                        )
                    )
            created_ids.append(prod.id)

        await db.commit()

    # 4. Generate 768-d embeddings
    for pid in created_ids:
        await refresh_product_embedding(pid)

    print("Seed complete.")


if __name__ == "__main__":
    asyncio.run(seed())