import json
import logging

from fastapi import APIRouter, Cookie, Depends
from fastapi.responses import StreamingResponse
from groq import AsyncGroq
from sqlalchemy.ext.asyncio import AsyncSession
import asyncio
from google import genai
from google.genai import types
from app.core.config import settings

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.schemas.ai import AIChatRequest
from app.services.rag_service import (
    build_system_prompt,
    retrieve_recent_orders,
    retrieve_relevant_products,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1", tags=["ai"])


async def _get_optional_user(
    access_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if not access_token:
        return None
    try:
        return await get_current_user(access_token=access_token, db=db)
    except Exception:
        return None


def _sse(event: str, data: dict | list | str) -> str:
    payload = json.dumps(data) if not isinstance(data, str) else json.dumps({"text": data})
    return f"event: {event}\ndata: {payload}\n\n"

@router.post("/ai/chat")
@router.post("/chat/stream")
async def chat_with_concierge(
    payload: AIChatRequest,
    user: User | None = Depends(_get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    products = await retrieve_relevant_products(db, payload.message, limit=4)
    orders = await retrieve_recent_orders(db, user.id) if user else []
    system_prompt = build_system_prompt(products, orders)

    async def event_stream():
        # 1. Send clickable product metadata immediately
        yield _sse("products", products)

        if not settings.GEMINI_API_KEY:
            yield _sse(
                "token",
                "AI chat is running without GEMINI_API_KEY configured. "
                "Here are the closest matching items from our catalog.",
            )
            yield _sse("done", {"status": "ok"})
            return

        try:
            client = genai.Client(api_key=settings.GEMINI_API_KEY)
            contents = [
                types.Content(
                    role="model" if m.role == "assistant" else "user",
                    parts=[types.Part.from_text(text=m.content)],
                )
                for m in payload.history[-6:]
            ]
            contents.append(
                types.Content(
                    role="user",
                    parts=[types.Part.from_text(text=payload.message)],
                )
            )

            stream = await client.aio.models.generate_content_stream(
                model="gemini-3.5-flash-lite",
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.4,
                    max_output_tokens=512,
                ),
            )
            async for chunk in stream:
                if chunk.text:
                    yield _sse("token", chunk.text)
        except Exception:
            logger.exception("Gemini streaming error")
            yield _sse(
                "token",
                "\n\n*(I had trouble completing that response. Please try again.)*",
            )
        finally:
            yield _sse("done", {"status": "ok"})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )