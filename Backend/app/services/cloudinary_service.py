import asyncio
import cloudinary
import cloudinary.uploader
from app.core.config import settings


def _configure() -> None:
    if not (
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    ):
        raise ValueError("Cloudinary credentials are not configured in .env.")

    cloudinary.config(
        cloud_name=settings.CLOUDINARY_CLOUD_NAME,
        api_key=settings.CLOUDINARY_API_KEY,
        api_secret=settings.CLOUDINARY_API_SECRET,
        secure=True,
    )


async def upload_variant_image(file_bytes: bytes, sku: str) -> str:
    """Uploads an image to Cloudinary and returns the optimized secure_url."""
    _configure()
    safe_sku = sku.strip().upper().replace(" ", "-")

    def _upload():
        result = cloudinary.uploader.upload(
            file_bytes,
            folder="smart-shop/products",
            public_id=safe_sku,
            overwrite=True,
            resource_type="image",
            transformation=[
                {"width": 900, "height": 1200, "crop": "fill", "gravity": "auto"},
                {"quality": "auto", "fetch_format": "auto"},
            ],
        )
        return result["secure_url"]

    return await asyncio.to_thread(_upload)