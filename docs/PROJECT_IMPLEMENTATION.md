# Full-Stack AI eCommerce Implementation Checklist

A complete, end-to-end roadmap for building and deploying a full-stack eCommerce platform with **FastAPI**, **Next.js (App Router)**, **Neon PostgreSQL (`pgvector`)**, **Stripe/JazzCash/EasyPaisa**, and a **Groq RAG Shopping Assistant**.

## Phase 0: Pre-Development Setup

**Goal:** Spend 30–60 minutes putting lightweight professional guardrails in place so the codebase stays clean, safe, and easy to debug as it grows.

* \[ \] **Git Branching & Commit Hygiene:** Initialize Git, add a root `.gitignore` covering `.env`, `__pycache__/`, `venv/`, `.next/`, and `node_modules/`, and make an initial commit. Work on short feature branches (e.g., `feat/auth`, `feat/catalog`) instead of committing straight to `main`.
* \[ \] **`.env.example` Templates:** Create both `backend/.env.example` and `frontend/.env.example` with placeholder keys (no real secrets) to document every required variable for Render/Vercel deployment.
* \[ \] **Code Formatting & Linting:**
  * \[ \] **Backend:** Install **Ruff** (`pip install ruff`) to auto-format and catch unused imports or syntax issues in FastAPI.
  * \[ \] **Frontend:** Keep Next.js's built-in **ESLint** (and optionally Prettier).
* \[ \] **Standardized API Error Format:** Stick to FastAPI's consistent `{"detail": "..."}` JSON shape and add a global exception handler so unhandled `500` errors never leak database stack traces or SQL queries to the browser.
* \[ \] **Basic Testing Harness (`pytest`):** Install `pytest` and `httpx` (`AsyncClient`) so you can write targeted tests for the three high-risk areas: auth permissions, `SELECT ... FOR UPDATE` checkout concurrency, and webhook idempotency.
* \[ \] **Third-Party Accounts Ready (Sandbox Keys Only):** Grab free **Neon**, **Cloudinary**, and **Stripe Test Mode** keys now so you don't lose momentum mid-build. *(Save Groq, Gemini, and Resend keys until Phases 3–4.)*

## Phase 1: Foundation, Auth & Admin

**Goal:** Stand up the database, user authentication, and an admin UI so you can populate real catalog data immediately.

### 1.1 Project & Database Setup

* \[ \] **Initialize Monorepo or Separate Folders** (`backend/` for FastAPI, `frontend/` for Next.js).

* \[ \] **Set Up Python Virtual Environment & Dependencies** (`fastapi[standard]`, `sqlalchemy[asyncio]`, `asyncpg`, `alembic`, `pgvector`, `pydantic-settings`, `sqladmin`, `pwdlib[bcrypt]`, `pyjwt`). *(Note: Using `pwdlib[bcrypt]` instead of unmaintained `passlib` to avoid `bcrypt >= 4.1` compatibility issues.)*

* \[ \] **Create Free Neon PostgreSQL Database** at [neon.tech](https://neon.tech) and copy the connection string.

* \[ \] **Enable `pgvector` Extension** in the Neon SQL Editor (`CREATE EXTENSION IF NOT EXISTS vector;`).

* \[ \] **Configure Environment-Aware Settings (`app/core/config.py`)**:

  * \[ \] Add `ENVIRONMENT=development|production`, `FRONTEND_URL`, `COOKIE_SECURE`, and `COOKIE_SAMESITE` (`"lax"` in dev, `"none"` in prod).

  * \[ \] Explicitly configure `CORSMiddleware` with `allow_origins=[settings.FRONTEND_URL]` and `allow_credentials=True` (never use `["*"]` with credentials).

* \[ \] **Configure Async SQLAlchemy Engine** (`app/db/session.py`) using `postgresql+asyncpg://` and `ssl=require`.

* \[ \] **Initialize Async Alembic** (`alembic init -t async alembic`) and link `Base.metadata` and `DATABASE_URL` in `alembic/env.py`.

* \[ \] **Verify Health Check Endpoint** (`GET /health`) confirming database connection and `pgvector` version.

### 1.2 Authentication & Roles

* \[ \] **Create `User` Model** with `id`, `email`, `hashed_password`, `full_name`, `role` (`customer` | `admin`), and `is_active`.

* \[ \] **Run Alembic Migration** for the `users` table (`alembic revision --autogenerate -m "add users"`).

* \[ \] **Build Password Hashing & JWT Utilities** using `pwdlib[bcrypt]` (access token + refresh token generation/verification).

* \[ \] **Implement Auth Endpoints** using HTTP-only cookies configured via `settings.COOKIE_SECURE` and `settings.COOKIE_SAMESITE`:

  * \[ \] `POST /api/v1/auth/register`

  * \[ \] `POST /api/v1/auth/login`

  * \[ \] `POST /api/v1/auth/refresh`

  * \[ \] `POST /api/v1/auth/logout`

  * \[ \] `GET /api/v1/auth/me`

* \[ \] **Create Role-Based Dependencies** (`get_current_user` and `require_admin`).

### 1.3 Catalog Models & Admin Panel (SQLAdmin)

* \[ \] **Create Catalog Database Models:**

  * \[ \] `Category` (`id`, `name`, `slug`, `description`)

  * \[ \] `Product` (`id`, `title`, `slug`, `description`, `category_id`, `is_featured`, `embedding` locked to `Vector(768)` to match `text-embedding-004`)

  * \[ \] `ProductVariant` (`id`, `product_id`, `sku`, `size`, `color`, `price`, `stock_quantity`, `image_url`)

* \[ \] **Run Alembic Migration** for catalog tables.

* \[ \] **Configure SQLAdmin Authentication Backend** restricting `/admin` access strictly to users with `role == "admin"`.

* \[ \] **Override SQLAdmin Model Hooks:**

  * \[ \] In `UserAdmin.on_model_change`, hash plaintext passwords before saving to the database.

  * \[ \] In `ProductAdmin.after_model_change`, schedule embedding generation as a non-blocking async background task.

* \[ \] **Mount SQLAdmin at `/admin`** and register `User`, `Category`, `Product`, and `ProductVariant` views.

* \[ \] **Seed Initial Catalog Data** via `/admin` using Cloudinary image URLs.

## Phase 2: Storefront Catalog & Persistent Cart

**Goal:** Build a clean Next.js browsing experience where visitors can explore products and manage a cart.

### 2.1 Catalog APIs & Next.js Storefront UI

* \[ \] **Build Paginated Product List Endpoint** (`GET /api/v1/products`) supporting query filters: `category`, `min_price`, `max_price`, `in_stock`, `sort`, `page`, and `limit`. *(Compute `MIN(product_variants.price)` via a SQLAlchemy subquery for listing prices and price sorting.)*

* \[ \] **Build Product Detail Endpoint** (`GET /api/v1/products/{slug}`) returning product metadata, variants, and real-time stock counts.

* \[ \] **Initialize Next.js App Router Project** (`frontend/`) with Tailwind CSS and Lucide icons.

* \[ \] **Configure API Client Utility** (`lib/api.ts`) with `credentials: "include"` for HTTP-only cookies.

* \[ \] **Build Storefront Pages:**

  * \[ \] Home Page (`/`) with featured products and category shortcuts.

  * \[ \] Catalog Page (`/products`) with URL-synced filter sidebar and pagination.

  * \[ \] Product Detail Page (`/products/[slug]`) with variant selector (size/color), dynamic pricing, and stock status badge.

### 2.2 Guest Cart (Client-Side)

* \[ \] **Create Cart State Provider / Store** (React Context or Zustand) persisted to `localStorage`.

* \[ \] **Implement Guest Cart Actions:** Add variant, update quantity, remove item, and clear cart.

* \[ \] **Add Live Subtotal & Item Counter** in the navbar badge and slide-over cart drawer.

* \[ \] **Validate Variant Stock Availability** (`POST /api/v1/cart/validate`) before allowing checkout or quantity increments beyond available stock.

### 2.3 Database Cart & Login Merging

* \[ \] **Create `Cart` and `CartItem` Models** linked to `User` and `ProductVariant`, and run Alembic migration.

* \[ \] **Build Authenticated Cart Endpoints:**

  * \[ \] `GET /api/v1/cart`

  * \[ \] `POST /api/v1/cart/items`

  * \[ \] `PATCH /api/v1/cart/items/{item_id}`

  * \[ \] `DELETE /api/v1/cart/items/{item_id}`

  * \[ \] `POST /api/v1/cart/merge`

* \[ \] **Implement Auto-Merge Flow on Login:** When a user logs in or registers, send their `localStorage` cart items to `/api/v1/cart/merge`, cap quantities at available stock, and clear `localStorage`.

## Phase 3: Checkout, Payment Webhooks & Order Tracking

**Goal:** Complete the end-to-end transaction lifecycle safely with both international and local payment flows.

### 3.1 Concurrency-Safe Checkout

* \[ \] **Create `Order` and `OrderItem` Models:**

  * \[ \] `Order` (`id`, `user_id`, `status` \[`PENDING`, `PAID`, `FAILED`, `SHIPPED`, `CANCELLED`\], `payment_provider`, `payment_reference`, `total_amount`, `shipping_address`, `created_at`)

  * \[ \] `OrderItem` (`id`, `order_id`, `variant_id`, `product_title_snapshot`, `variant_label_snapshot`, `unit_price_snapshot`, `quantity`)

* \[ \] **Run Alembic Migration** for order tables.

* \[ \] **Implement Atomic `POST /api/v1/checkout` Endpoint:**

  * \[ \] Open a database transaction and lock requested variant rows using `SELECT ... FOR UPDATE`.

  * \[ \] Verify sufficient stock for every item (rollback with `409 Conflict` if any item is out of stock).

  * \[ \] Decrement variant stock (or reserve stock) and copy current prices/titles into immutable `OrderItem` rows.

  * \[ \] Create `Order` with `PENDING` status and clear the user's cart.

* \[ \] **Handle Abandoned `PENDING` Orders:** Add an admin action or lightweight TTL expiry task to mark stale `PENDING` orders as `CANCELLED` and restore their reserved stock.

### 3.2 Multi-Gateway Integration & Webhooks

* \[ \] **Stripe Checkout (Test Mode):**

  * \[ \] Create `POST /api/v1/payments/stripe/create-session` to generate a Stripe Checkout URL.

  * \[ \] Create `POST /api/v1/webhooks/stripe` reading **raw request bytes** (`await request.body()`, not a Pydantic JSON model) to verify `stripe-signature`, check idempotency (`Order.status != PAID`), and mark the order `PAID`.

* \[ \] **JazzCash & EasyPaisa Flow:**

  * \[ \] Create `POST /api/v1/payments/local/initiate` generating signed payload parameters for JazzCash / EasyPaisa sandbox.

  * \[ \] Create idempotent `POST /api/v1/webhooks/local-payment` verifying the HMAC-SHA256 signature before updating order status.

  * \[ \] Add a **"Simulate Local Payment Success"** button on the sandbox/demo checkout screen so portfolio reviewers can test the webhook flow without Pakistani merchant credentials.

### 3.3 Order History & Confirmation Emails

* \[ \] **Build Order Endpoints:** `GET /api/v1/orders` (list) and `GET /api/v1/orders/{order_id}` (receipt details).

* \[ \] **Build Next.js Customer Orders Dashboard** (`/orders`) showing order status badges, payment method, and itemized snapshots.

* \[ \] **Configure Email Service** (Resend or Brevo free tier API key in `.env`).

* \[ \] **Trigger Async Order Confirmation Emails** via FastAPI `BackgroundTasks` inside the payment webhook handler once an order transitions to `PAID`.

## Phase 4: AI Search, RAG Assistant & Portfolio Deployment

**Goal:** Add standout AI capabilities and deploy the full stack for \$0.

### 4.1 Hybrid `pgvector` Search

* \[ \] **Create Embedding Generator Service** (`app/services/embeddings.py`) using Google Gemini Embeddings (`text-embedding-004`, 768 dimensions).

* \[ \] **Auto-Generate Embeddings on Product Save:** Hook into SQLAdmin `after_model_change` (as an async background task) to embed `title + description + category` whenever a product is created or updated.

* \[ \] **Create HNSW or IVFFlat Index** on `products.embedding` in PostgreSQL for fast cosine distance (`<=>`) queries.

* \[ \] **Build Hybrid Search Endpoint (`GET /api/v1/products/search`):** Combine `pgvector` cosine similarity ranking with PostgreSQL full-text / `ILIKE` keyword matching using Reciprocal Rank Fusion (RRF) or weighted scoring.

* \[ \] **Connect Search Bar in Next.js** with debounced queries and instant search results.

### 4.2 Streaming RAG Shopping Assistant

* \[ \] **Create RAG Retrieval & Prompt Pipeline (`app/services/rag_chat.py`):**

  * \[ \] Embed the user's question and fetch the top 4–5 relevant products joined with `ProductVariant` where `stock_quantity > 0` so sold-out items are never recommended.

  * \[ \] Format retrieved products into structured context with strict instructions not to hallucinate products or prices.

* \[ \] **Build Streaming Chat Endpoint (`POST /api/v1/chat/stream`):**

  * \[ \] Stream tokens from **Groq API** (`llama-3.3-70b-versatile` or `llama-3.1-8b-instant`) using FastAPI `StreamingResponse` (`text/event-stream`).

  * \[ \] Emit a structured JSON event at the end (or beginning) of the stream containing matched product metadata (`slug`, `title`, `price`, `image_url`).

* \[ \] **Build Slide-Over AI Chat Widget in Next.js:**

  * \[ \] Parse SSE chunks in real time for smooth typing animation.

  * \[ \] Render clickable product recommendation cards directly inside assistant messages.

### 4.3 Zero-Cost Deployment & Portfolio Polish

* \[ \] **Create One-Click Database Seed Script (`scripts/seed.py`):** Populates an admin user, categories, realistic products/variants, and pre-computed `pgvector` embeddings.

* \[ \] **Deploy FastAPI Backend to Render (or Koyeb):**

  * \[ \] Configure environment variables (`ENVIRONMENT=production`, `DATABASE_URL`, `JWT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `FRONTEND_URL`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`).

  * \[ \] Set start command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

* \[ \] **Deploy Next.js Frontend to Vercel:**

  * \[ \] Set `NEXT_PUBLIC_API_URL` to your deployed FastAPI backend URL and verify CORS + cross-origin cookie (`Secure`, `SameSite=None`) settings.

* \[ \] **Add Portfolio UX Polish:**

  * \[ \] Add a friendly cold-start banner/loader on the frontend when waking up the free-tier Render instance.

  * \[ \] Add a demo credentials banner (test customer + admin logins) and an "Architecture Overview" modal highlighting concurrency locking, hybrid `pgvector` search, and streaming RAG.