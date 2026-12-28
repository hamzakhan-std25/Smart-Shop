import asyncio
import re
from uuid import UUID

import asyncio
from sqladmin import Admin, BaseView, ModelView, action, expose
from sqladmin.authentication import AuthenticationBackend
from sqlalchemy import func, select
from starlette.requests import Request
from starlette.responses import  HTMLResponse, RedirectResponse
from markupsafe import Markup
from starlette.datastructures import UploadFile
from wtforms import FileField


from wtforms import FileField
from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.core.security import hash_password, verify_password
from app.models.catalog import Category, Product, ProductVariant
from app.models.user import User, UserRole
from app.services.embeddings import refresh_product_embedding



from app.services.cloudinary_service import upload_variant_image

def slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    return re.sub(r"[\s_-]+", "-", text)


# ---------------------------------------------------------
# 1. STRICT SESSION AUTHENTICATION
# ---------------------------------------------------------
class AdminAuth(AuthenticationBackend):
    async def login(self, request: Request) -> bool:
        form = await request.form()
        email = form.get("username")
        password = form.get("password")

        if not email or not password:
            return False

        async with AsyncSessionLocal() as db:
            user = await db.scalar(
                select(User).where(User.email == str(email).strip().lower())
            )
            if (
                user
                and user.is_active
                and user.role == UserRole.ADMIN
                and verify_password(str(password), user.hashed_password)
            ):
                request.session.update({
                    "admin_user_id": str(user.id),
                    "admin_email": user.email,
                })
                return True
        return False

    async def logout(self, request: Request) -> bool:
        request.session.clear()
        return True

    async def authenticate(self, request: Request) -> bool:
        admin_id = request.session.get("admin_user_id")
        if not admin_id:
            return False
    
        try:
            admin_uuid = UUID(str(admin_id))
        except (ValueError, TypeError):
            request.session.clear()
            return False
    
        async with AsyncSessionLocal() as db:
            user = await db.scalar(select(User).where(User.id == admin_uuid))
            if not user or not user.is_active or user.role != UserRole.ADMIN:
                request.session.clear()
                return False
        return True



# ---------------------------------------------------------
# 2. CUSTOM STORE CONTROL OVERVIEW
# ---------------------------------------------------------
class StoreControlView(BaseView):
    name = "Store Control"
    name_plural = "Control Center"
    icon = "fa-solid fa-gauge-high"

    @expose("/control-center", methods=["GET"])
    async def control_center(self, request: Request):
        async with AsyncSessionLocal() as db:
            total_users = await db.scalar(select(func.count(User.id))) or 0
            total_products = await db.scalar(select(func.count(Product.id))) or 0
            out_of_stock = await db.scalar(
                select(func.count(ProductVariant.id)).where(
                    ProductVariant.stock_quantity <= 0
                )
            ) or 0
            low_stock = await db.scalar(
                select(func.count(ProductVariant.id)).where(
                    ProductVariant.stock_quantity > 0,
                    ProductVariant.stock_quantity <= 5,
                )
            ) or 0

        # Renders a clean standalone control summary inside the SQLAdmin layout
        html = f"""
        <div style="padding: 24px; font-family: sans-serif;">
            <h2>E-Commerce Command Center</h2>
            <p style="color: #666;">Logged in as: <strong>{request.session.get("admin_email")}</strong></p>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-top: 20px;">
                <div style="padding: 16px; border: 1px solid #ddd; border-radius: 8px; background: #fff;">
                    <div style="font-size: 13px; color: #666;">Total Users</div>
                    <div style="font-size: 28px; font-weight: bold;">{total_users}</div>
                </div>
                <div style="padding: 16px; border: 1px solid #ddd; border-radius: 8px; background: #fff;">
                    <div style="font-size: 13px; color: #666;">Active Products</div>
                    <div style="font-size: 28px; font-weight: bold;">{total_products}</div>
                </div>
                <div style="padding: 16px; border: 1px solid #f59e0b; border-radius: 8px; background: #fffbeb;">
                    <div style="font-size: 13px; color: #b45309;">Low Stock SKUs (≤5)</div>
                    <div style="font-size: 28px; font-weight: bold; color: #b45309;">{low_stock}</div>
                </div>
                <div style="padding: 16px; border: 1px solid #ef4444; border-radius: 8px; background: #fef2f2;">
                    <div style="font-size: 13px; color: #b91c1c;">Out of Stock SKUs</div>
                    <div style="font-size: 28px; font-weight: bold; color: #b91c1c;">{out_of_stock}</div>
                </div>
            </div>
        </div>
        """
        return HTMLResponse(html)


# ---------------------------------------------------------
# 3. USER & ACCESS CONTROL
# ---------------------------------------------------------
class UserAdmin(ModelView, model=User):
    name = "User"
    name_plural = "Users & Roles"
    icon = "fa-solid fa-users-gear"

    column_list = [
        User.id, User.full_name, User.email,
        User.role, User.is_active, User.created_at,
    ]
    column_searchable_list = [User.email, User.full_name]
    column_sortable_list = [User.id, User.role, User.is_active, User.created_at]
    column_default_sort = [(User.created_at, True)]
    form_excluded_columns = [User.created_at]
    can_export = True

    form_widget_args = {
        "hashed_password": {
            "placeholder": "Enter plain password (auto-hashed on save)",
        }
    }

    async def on_model_change(
        self, data: dict, model: User, is_created: bool, request: Request
    ):
        # Prevent self-demotion or self-deactivation
        current_admin_id = request.session.get("admin_user_id")
        if not is_created and str(model.id) == str(current_admin_id):
            if data.get("role") != UserRole.ADMIN or not data.get("is_active", True):
                raise ValueError(
                    "Security Lock: You cannot demote or deactivate your own admin account."
                )

        raw_pw = data.get("hashed_password")
        if raw_pw and (is_created or not raw_pw.startswith(("$2", "$argon2"))):
            data["hashed_password"] = hash_password(raw_pw)

    async def on_model_delete(self, model: User, request: Request):
        if str(model.id) == str(request.session.get("admin_user_id")):
            raise ValueError(
                "Security Lock: You cannot delete your own active admin account."
            )


# ---------------------------------------------------------
# 4. CATEGORY CONTROL (PROTECTED FROM ACCIDENTAL DELETE)
# ---------------------------------------------------------
class CategoryAdmin(ModelView, model=Category):
    name = "Category"
    name_plural = "Categories"
    icon = "fa-solid fa-folder-tree"

    column_list = [Category.id, Category.name, Category.slug]
    column_searchable_list = [Category.name, Category.slug]
    column_sortable_list = [Category.id, Category.name]
    can_delete = True  # make it false if you want to prevent deletion
    can_export = True

    async def on_model_change(
        self, data: dict, model: Category, is_created: bool, request: Request
    ):
        # 1) Normalize whatever slug was submitted (or derive it from the name)
        if data.get("slug"):
            data["slug"] = slugify(data["slug"])
        elif data.get("name"):
            data["slug"] = slugify(data["name"])

        slug = data.get("slug")
        if not slug:
            return

        # 2) Check uniqueness against the DB (excluding the record being edited)
        async with AsyncSessionLocal() as db:
            stmt = select(Category.id).where(Category.slug == slug)
            if not is_created and getattr(model, "id", None) is not None:
                stmt = stmt.where(Category.id != model.id)

            if await db.scalar(stmt):
                raise ValueError(
                    f"Slug '{slug}' is already used by another category. "
                    f"Please choose a different slug (e.g. '{slug}-2')."
                )


# ---------------------------------------------------------
# 5. PRODUCT CATALOG & MERCHANDISING CONTROL
# ---------------------------------------------------------
class ProductAdmin(ModelView, model=Product):
    name = "Product"
    name_plural = "Products"
    icon = "fa-solid fa-box-open"

    column_list = [
        Product.id,
        Product.title,
        Product.slug,
        Product.category_id,
        Product.is_featured,
    ]
    form_excluded_columns = [Product.embedding]
    column_details_exclude_list = [Product.embedding]
    column_searchable_list = [Product.title, Product.slug]
    column_sortable_list = [
        Product.id, Product.title, Product.category_id, Product.is_featured,
    ]
    column_default_sort = [(Product.id, True)]
    page_size = 25
    can_export = True

    @action(
        name="mark_featured",
        label="Feature Selected Products",
        confirmation_message="Mark selected products as Featured on storefront?",
        add_in_detail=True,
        add_in_list=True,
    )
    async def mark_featured(self, request: Request):
        pks = request.query_params.get("pks", "").split(",")
        ids = [int(pk) for pk in pks if pk.isdigit()]
        if ids:
            async with AsyncSessionLocal() as db:
                products = (
                    await db.scalars(select(Product).where(Product.id.in_(ids)))
                ).all()
                for p in products:
                    p.is_featured = True
                await db.commit()
        return RedirectResponse(
            request.url_for("admin:list", identity=self.identity), status_code=302
        )

    @action(
        name="unmark_featured",
        label="Remove Featured Status",
        confirmation_message="Remove Featured status from selected products?",
        add_in_list=True,
    )
    async def unmark_featured(self, request: Request):
        pks = request.query_params.get("pks", "").split(",")
        ids = [int(pk) for pk in pks if pk.isdigit()]
        if ids:
            async with AsyncSessionLocal() as db:
                products = (
                    await db.scalars(select(Product).where(Product.id.in_(ids)))
                ).all()
                for p in products:
                    p.is_featured = False
                await db.commit()
        return RedirectResponse(
            request.url_for("admin:list", identity=self.identity), status_code=302
        )

    async def on_model_change(
        self, data: dict, model: Product, is_created: bool, request: Request
    ):
        if data.get("slug"):
            data["slug"] = slugify(data["slug"])
        elif data.get("title"):
            data["slug"] = slugify(data["title"])

        slug = data.get("slug")
        if slug:
            async with AsyncSessionLocal() as db:
                stmt = select(Product.id).where(Product.slug == slug)
                if not is_created and getattr(model, "id", None) is not None:
                    stmt = stmt.where(Product.id != model.id)
                if await db.scalar(stmt):
                    raise ValueError(
                        f"Slug '{slug}' is already used by another product."
                    )

    async def after_model_change(self, data: dict, model: Product, is_created: bool, request: Request):
        asyncio.create_task(refresh_product_embedding(model.id))
        pass


# ---------------------------------------------------------
# 6. SKU, PRICING & INVENTORY CONTROL
# ---------------------------------------------------------


class ProductVariantAdmin(ModelView, model=ProductVariant):
    name = "Variant / SKU"
    name_plural = "Inventory & Variants"
    icon = "fa-solid fa-tags"

    column_list = [
        ProductVariant.id,
        ProductVariant.image_url,
        ProductVariant.sku,
        ProductVariant.size,
        ProductVariant.color,
        ProductVariant.price,
        ProductVariant.stock_quantity,
    ]
    column_searchable_list = [
        ProductVariant.sku,
        ProductVariant.color,
        ProductVariant.size,
    ]
    column_sortable_list = [
        ProductVariant.id,
        ProductVariant.sku,
        ProductVariant.price,
        ProductVariant.stock_quantity,
    ]
    column_default_sort = [(ProductVariant.stock_quantity, False)]  # Lowest stock surfaces first
    page_size = 50
    can_export = True

    # Add a file upload field alongside image_url
    form_overrides = {
        "image_url": FileField,
    }
    form_args = {
        "image_url": {
            "label": "Product Image (Upload to Cloudinary)",
            "description": "Upload a JPG, PNG, or WebP image.",
        }
    }

    column_formatters = {
        ProductVariant.image_url: lambda m, a: (
            Markup(
                f'<img src="{m.image_url}" style="height:48px;width:36px;'
                f'object-fit:cover;border-radius:4px;border:1px solid #e5e7eb;" />'
            )
            if m.image_url
            else "—"
        ),
        ProductVariant.sku: lambda m, a: m.sku.upper(),
        ProductVariant.price: lambda m, a: f"{m.price:,.2f}",
        ProductVariant.stock_quantity: lambda m, a: (
            "OUT OF STOCK (0)"
            if m.stock_quantity <= 0
            else f"LOW ({m.stock_quantity})"
            if m.stock_quantity <= 5
            else f"In Stock ({m.stock_quantity})"
        ),
    }

    @action(
        name="restock_plus_10",
        label="Quick Restock (+10 Units)",
        confirmation_message="Add +10 units to stock for selected SKUs?",
        add_in_detail=True,
        add_in_list=True,
    )
    async def restock_plus_10(self, request: Request):
        pks = request.query_params.get("pks", "").split(",")
        ids = [int(pk) for pk in pks if pk.isdigit()]
        if ids:
            async with AsyncSessionLocal() as db:
                variants = (
                    await db.scalars(
                        select(ProductVariant).where(ProductVariant.id.in_(ids))
                    )
                ).all()
                for v in variants:
                    v.stock_quantity += 10
                await db.commit()
        return RedirectResponse(
            request.url_for("admin:list", identity=self.identity), status_code=302
        )

    @action(
        name="zero_out_stock",
        label="Mark Out of Stock (0)",
        confirmation_message="Set stock quantity to 0 for selected SKUs?",
        add_in_list=True,
    )
    async def zero_out_stock(self, request: Request):
        pks = request.query_params.get("pks", "").split(",")
        ids = [int(pk) for pk in pks if pk.isdigit()]
        if ids:
            async with AsyncSessionLocal() as db:
                variants = (
                    await db.scalars(
                        select(ProductVariant).where(ProductVariant.id.in_(ids))
                    )
                ).all()
                for v in variants:
                    v.stock_quantity = 0
                await db.commit()
        return RedirectResponse(
            request.url_for("admin:list", identity=self.identity), status_code=302
        )

    async def on_model_change(
        self, data: dict, model: ProductVariant, is_created: bool, request: Request
    ):
        if data.get("sku"):
            data["sku"] = data["sku"].strip().upper()

        if data.get("price") is not None and float(data["price"]) < 0:
            raise ValueError("Price cannot be negative.")
        if data.get("stock_quantity") is not None and int(data["stock_quantity"]) < 0:
            raise ValueError("Stock quantity cannot be negative.")


        # Handle Cloudinary upload if a file was selected
        uploaded_file = data.get("image_url")
        if isinstance(uploaded_file, UploadFile) and uploaded_file.filename:
            file_bytes = await uploaded_file.read()
            if file_bytes:
                sku_for_name = data.get("sku") or getattr(model, "sku", "variant")
                data["image_url"] = await upload_variant_image(file_bytes, sku_for_name)
            else:
                # Keep existing image on edit if no new file was uploaded
                data["image_url"] = getattr(model, "image_url", None) if not is_created else None
        elif not isinstance(uploaded_file, str):
            # Keep existing image on edit when file input is left empty
            data["image_url"] = getattr(model, "image_url", None) if not is_created else None


        
        if isinstance(uploaded_file, UploadFile) and uploaded_file.filename:
            file_bytes = await uploaded_file.read()
            if file_bytes:
                sku_for_name = data.get("sku") or getattr(model, "sku", "variant")
                data["image_url"] = await upload_variant_image(file_bytes, sku_for_name)

        sku = data.get("sku")
        if sku:
            async with AsyncSessionLocal() as db:
                stmt = select(ProductVariant.id).where(ProductVariant.sku == sku)
                if not is_created and getattr(model, "id", None) is not None:
                    stmt = stmt.where(ProductVariant.id != model.id)
                if await db.scalar(stmt):
                    raise ValueError(f"SKU '{sku}' already exists.")

    async def after_model_change(
        self, data: dict, model: ProductVariant, is_created: bool, request: Request
    ):
        if model.product_id:
            asyncio.create_task(refresh_product_embedding(model.product_id))




# ---------------------------------------------------------
# 7. INITIALIZATION
# ---------------------------------------------------------
def setup_admin(app) -> Admin:
    auth_backend = AdminAuth(secret_key=settings.JWT_SECRET_KEY)
    admin = Admin(
        app=app,
        engine=engine,
        authentication_backend=auth_backend,
        base_url="/admin",
        title="Store Command Admin",
    )
    admin.add_view(StoreControlView)
    admin.add_view(UserAdmin)
    admin.add_view(CategoryAdmin)
    admin.add_view(ProductAdmin)
    admin.add_view(ProductVariantAdmin)
    return admin