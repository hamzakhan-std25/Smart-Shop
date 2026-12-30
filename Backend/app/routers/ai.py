import asyncio
import json
import logging
import uuid

from fastapi import APIRouter, Cookie, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.core.dependencies import get_current_user_id
from app.schemas.ai import AIChatRequest
from app.services.rag_service import (
    build_system_prompt,
    retrieve_recent_orders,
    retrieve_relevant_products,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1", tags=["ai"])

# Reuse a single GenAI client across requests to keep HTTP/TLS connections warm
_genai_client = (
    genai.Client(api_key=settings.GEMINI_API_KEY) if settings.GEMINI_API_KEY else None
)


def _get_optional_user_id(
    access_token: str | None = Cookie(default=None),
) -> uuid.UUID | None:
    """Extracts user_id from JWT cookie in <0.1ms with zero database queries."""
    if not access_token:
        return None
    try:
        return get_current_user_id(access_token=access_token)
    except Exception:
        return None


def _sse(event: str, data: dict | list | str) -> str:
    payload = json.dumps(data) if not isinstance(data, str) else json.dumps({"text": data})
    return f"event: {event}\ndata: {payload}\n\n"



@router.post("/ai/chat")
@router.post("/chat/stream")
async def chat_with_concierge(
    payload: AIChatRequest,
    user_id: uuid.UUID | None = Depends(_get_optional_user_id),
):
    async def fetch_products():
        async with AsyncSessionLocal() as prod_db:
            return await retrieve_relevant_products(prod_db, payload.message, limit=2)

    async def fetch_orders():
        if not user_id:
            return []
        async with AsyncSessionLocal() as order_db:
            return await retrieve_recent_orders(order_db, user_id)

    # Run product search (embedding + pgvector) and order history lookup concurrently
    products, orders = await asyncio.gather(fetch_products(), fetch_orders())
    system_prompt = build_system_prompt(products, orders)

    async def event_stream():
        # 1. Send clickable product metadata immediately before LLM starts generating
        yield _sse("products", products)

        if not _genai_client:
            yield _sse(
                "token",
                "AI chat is running without GEMINI_API_KEY configured. "
                "Here are the closest matching items from our catalog.",
            )
            yield _sse("done", {"status": "ok"})
            return

        try:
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

            stream = await _genai_client.aio.models.generate_content_stream(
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
