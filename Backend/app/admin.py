from sqladmin import Admin, ModelView
from sqladmin.authentication import AuthenticationBackend
from sqlalchemy import select
from starlette.requests import Request

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.core.security import hash_password, verify_password
from app.models.catalog import Category, Product, ProductVariant
from app.models.user import User, UserRole


class AdminAuth(AuthenticationBackend):
    async def login(self, request: Request) -> bool:
        form = await request.form()
        email = form.get("username")
        password = form.get("password")
        if not email or not password:
            return False

        async with AsyncSessionLocal() as db:
            user = await db.scalar(select(User).where(User.email == str(email)))
            if (
                user
                and user.is_active
                and user.role == UserRole.ADMIN
                and verify_password(str(password), user.hashed_password)
            ):
                request.session.update({"admin_user_id": str(user.id)})
                return True
        return False

    async def logout(self, request: Request) -> bool:
        request.session.clear()
        return True

    async def authenticate(self, request: Request) -> bool:
        return "admin_user_id" in request.session


class UserAdmin(ModelView, model=User):
    column_list = [User.id, User.full_name, User.email, User.role, User.is_active, User.created_at]
    column_searchable_list = [User.email, User.full_name]
    form_excluded_columns = [User.created_at]

    async def on_model_change(self, data: dict, model: User, is_created: bool, request: Request):
        raw_pw = data.get("hashed_password")
        if raw_pw and (is_created or not raw_pw.startswith("$2")):
            data["hashed_password"] = hash_password(raw_pw)


class CategoryAdmin(ModelView, model=Category):
    column_list = [Category.id, Category.name, Category.slug]


class ProductAdmin(ModelView, model=Product):
    column_list = [
        Product.id,
        Product.title,
        Product.slug,
        Product.category_id,
        Product.is_featured,
    ]
    column_searchable_list = [Product.title, Product.slug]

    async def after_model_change(
        self, data: dict, model: Product, is_created: bool, request: Request
    ):
        # Phase 4.1 hook: enqueue async embedding generation for `model.id`
        pass

class ProductVariantAdmin(ModelView, model=ProductVariant):
    column_list = [
        ProductVariant.id,
        ProductVariant.sku,
        ProductVariant.size,
        ProductVariant.color,
        ProductVariant.price,
        ProductVariant.stock_quantity,
    ]


def setup_admin(app) -> Admin:
    auth_backend = AdminAuth(secret_key=settings.JWT_SECRET_KEY)
    admin = Admin(app=app, engine=engine, authentication_backend=auth_backend, base_url="/admin")
    admin.add_view(UserAdmin)
    admin.add_view(CategoryAdmin)
    admin.add_view(ProductAdmin)
    admin.add_view(ProductVariantAdmin)
    return admin