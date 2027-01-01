# Smart Shop - Project Documentation

Smart Shop is a full-stack apparel e-commerce application with a Next.js storefront, a FastAPI API, PostgreSQL inventory and order storage, integrated payments, and AI-assisted product discovery.

This document is written for prospective clients, recruiters, developers, and operators. It describes the implemented application and its operational setup; external service credentials and deployment URLs are intentionally not included.

## Project at a Glance

| Area | Implementation |
|---|---|
| Storefront | Next.js App Router, React, TypeScript, Tailwind CSS |
| API | FastAPI, Python, Pydantic |
| Data layer | Async SQLAlchemy, PostgreSQL, Alembic |
| Authentication | JWT access and refresh tokens in HTTP-only cookies |
| Catalog | Categories, products, size/color variants, pricing, stock |
| Cart | Guest cart in browser storage and authenticated database cart |
| Checkout | Locked stock reservation, order snapshots, payment handoff |
| Payments | Stripe Checkout and a signed local-payment demo flow |
| AI | Gemini embeddings, pgvector semantic search, keyword/vector RRF, streaming shopping assistant |
| Administration | SQLAdmin with administrator-only authentication |
| Hosting | Frontend on Vercel; backend configured for Render |

## Product Overview

### Shopper experience

- Browse featured products and categories.
- Filter and paginate the catalog; sort by newest or price.
- Open product details, choose a size/color variant, and see price and stock.
- Add products to a persistent guest cart or a signed-in user's database cart.
- Merge guest cart items into the user's cart at sign-in, capping merged quantities to stock.
- Validate cart stock before navigating to checkout.
- Check out through Stripe or the local-payment demonstration flow.
- View order status, payment method, and item details based on purchase-time snapshots.
- Search products and ask the AI concierge for grounded product suggestions.
- Submit a customer support inquiry from the contact page.

### Store operations

Administrators can manage users, categories, products, variants, prices, and inventory through the SQLAdmin interface at `/admin`. Product and variant changes schedule embedding refreshes. The admin interface also provides inventory-oriented views and actions.

## Architecture

```mermaid
flowchart LR
    Browser[Next.js storefront] -->|HTTPS / JSON / cookies| API[FastAPI]
    Browser -->|SSE chat| API
    API --> DB[(Neon PostgreSQL + pgvector)]
    API --> Stripe[Stripe Checkout / webhook]
    API --> Gemini[Gemini embeddings and chat]
    API --> Resend[Resend email]
    API --> Cloudinary[Cloudinary image storage]
    Vercel[Vercel hosting] --> Browser
    Render[Render hosting] --> API
```

### Request and data flow

1. The Next.js application calls the API using `NEXT_PUBLIC_API_URL`.
2. Authenticated requests carry HTTP-only access/refresh cookies. CORS is restricted to the configured frontend origin and allows credentials.
3. FastAPI validates input with Pydantic and accesses PostgreSQL through async SQLAlchemy sessions.
4. Alembic maintains the schema, including the pgvector extension and product embedding index.
5. Checkout locks variant rows, validates and reserves current inventory, snapshots product details into order items, creates a pending order, and clears the user's database cart in a transaction.
6. Payment webhooks verify provider signatures and transition orders to paid. Confirmation emails are scheduled through FastAPI background tasks.
7. Search combines keyword and vector rankings using Reciprocal Rank Fusion. The AI assistant retrieves in-stock products and, for authenticated users, recent order context before streaming a response.

## Technology Details

### Frontend

- Next.js App Router and React with TypeScript.
- Tailwind CSS for responsive styling.
- Lucide React icons.
- React Context providers for auth and cart state.
- `localStorage` persistence for guest cart items.
- Streaming chat client that consumes Server-Sent Events (SSE).

### Backend

- FastAPI routes grouped by authentication, catalog, cart, checkout/orders, and AI.
- Pydantic schemas validate requests and define response shapes.
- Async SQLAlchemy models and sessions use PostgreSQL UUID identifiers.
- Alembic migrations manage schema changes.
- Ruff configuration and pytest/HTTPX test dependencies are included.
- A request timing middleware returns `X-Process-Time` to help identify latency.

### AI search and assistant

- Product and query embeddings are generated with the Google GenAI SDK at 768 dimensions.
- The current embedding model configured in code is `gemini-embedding-001`.
- PostgreSQL pgvector cosine distance ranks semantic candidates; an HNSW cosine index supports vector lookup.
- Search fuses keyword and semantic rankings using Reciprocal Rank Fusion (RRF).
- The assistant streams generated tokens over SSE and sends product recommendation metadata separately.
- Retrieval limits products to those with at least one in-stock variant. The system prompt instructs the model to use supplied catalog and order context rather than invent products or prices.
- Current chat generation uses Gemini; provider/model choices are in `Backend/app/routers/ai.py`.

### Payments and order integrity

- Stripe Checkout sessions are created from server-calculated order items and totals.
- Stripe webhooks read the raw request body and validate the Stripe signature.
- Local payment callbacks verify an HMAC-SHA256 signature. The local gateway page is a sandbox/demo simulator, not a connection to a real JazzCash or EasyPaisa merchant account.
- Payment webhooks are idempotent for orders already marked paid.
- Order items preserve product title, variant label, SKU, unit price, and quantity at purchase time.
- Pending-order expiry logic restores reserved stock when expired orders are reclaimed during checkout.

## Data Model

| Entity | Purpose |
|---|---|
| `User` | Customer/admin identity, email, password hash, role, active state |
| `Category` | Product category name, slug, and description |
| `Product` | Title, slug, description, category, featured flag, 768-dimensional embedding |
| `ProductVariant` | SKU, size, color, price, stock quantity, image URL |
| `Cart` | One persistent cart per user |
| `CartItem` | Variant and quantity in a user's cart |
| `Order` | Owner, status, payment provider/reference, amount, shipping address, expiry |
| `OrderItem` | Immutable purchase-time product/variant/price snapshot |

Order statuses currently defined in the model are `pending`, `paid`, `shipped`, `delivered`, and `cancelled`.

## API Reference

The API is versioned under `/api/v1`. Interactive API documentation is available at `/docs` when the backend is running.

### Health and administration

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Checks database connectivity and reports the pgvector extension version |
| `GET` | `/docs` | FastAPI Swagger UI |
| `GET` | `/redoc` | ReDoc API documentation |
| `GET` / `POST` | `/admin` | SQLAdmin interface; sign-in is restricted to active administrators |

### Authentication

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Create a customer account and set auth cookies |
| `POST` | `/api/v1/auth/login` | Public | Authenticate and set auth cookies |
| `POST` | `/api/v1/auth/refresh` | Refresh cookie | Renew access and refresh cookies |
| `POST` | `/api/v1/auth/logout` | Cookie | Clear auth cookies |
| `GET` | `/api/v1/auth/me` | Access cookie | Return the current user |

### Catalog and search

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/categories` | List categories |
| `GET` | `/api/v1/products` | Paginated catalog; supports category, featured, price, stock, sort, page, and limit filters |
| `GET` | `/api/v1/products/{slug}` | Product detail and variants |
| `GET` | `/api/v1/products/search?q=...&limit=...` | Hybrid keyword and semantic product search |

### Cart

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/cart/validate` | Public | Validate requested variant quantities against current stock |
| `GET` | `/api/v1/cart` | Access cookie | Get or create the user's cart |
| `POST` | `/api/v1/cart/items` | Access cookie | Add a variant to the cart |
| `PATCH` | `/api/v1/cart/items/{item_id}` | Access cookie | Change a cart item quantity |
| `DELETE` | `/api/v1/cart/items/{item_id}` | Access cookie | Remove a cart item |
| `POST` | `/api/v1/cart/merge` | Access cookie | Merge guest cart items into the user's cart |

### Checkout, payments, and orders

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/checkout` | Access cookie | Reserve inventory, create a pending order, and return a payment URL |
| `POST` | `/api/v1/webhooks/stripe` | Stripe signature | Verify Stripe event and update payment status |
| `POST` | `/api/v1/webhooks/local-payment` | HMAC signature | Verify local sandbox payment callback |
| `GET` | `/api/v1/orders` | Access cookie | List the signed-in user's orders |
| `GET` | `/api/v1/orders/{order_id}` | Access cookie | Get an owned order and receipt items |

### AI assistant

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/chat/stream` | Optional access cookie | Stream assistant responses and product metadata over SSE |
| `POST` | `/api/v1/ai/chat` | Optional access cookie | Alias for the streaming AI chat endpoint |

## Security and Privacy Notes

- Passwords are hashed with Pwdlib bcrypt; plaintext passwords are not stored.
- Access and refresh tokens are delivered in HTTP-only cookies.
- Production should use `COOKIE_SECURE=true` and `COOKIE_SAMESITE=none` when frontend and API are on separate HTTPS origins.
- CORS must use the exact deployed frontend origin; do not use a wildcard with credentialed requests.
- Checkout totals and stock are computed from the database, not trusted from browser-provided prices.
- Variant rows are locked during order creation to prevent concurrent checkouts from overselling stock.
- Order endpoints scope queries to the authenticated user.
- Stripe webhook verification uses the raw body and Stripe signature; local callbacks use constant-time HMAC comparison.
- Never commit `.env` files, API keys, database URLs, webhook secrets, or real customer data.
- The seed script defines demo account defaults. Rotate or remove demo accounts and passwords before using the database for a public or production store.
- The support contact page sends form submissions to the configured Formspree endpoint. Configure the correct endpoint before accepting real customer inquiries.

## Repository Layout

```text
Backend/
  alembic/                 Database migration environment and revisions
  app/
    core/                  Settings, database, auth dependencies, errors
    models/                User, catalog, cart, and order SQLAlchemy models
    routers/               Auth, catalog, cart, checkout/orders, AI APIs
    schemas/               Pydantic request and response schemas
    services/              Checkout, embeddings, RAG, email, Cloudinary
  scripts/seed.py          Demo users and sample catalog seeding
  test/                    Pytest suite
  requirements.txt         Runtime dependencies
  requirements-dev.txt     Test and development dependencies
  pyproject.toml           Ruff, pytest, and coverage configuration
Frontend/
  app/                     Next.js routes and global styles
  components/              Navbar, cart drawer, search, AI, portfolio UI
  context/                 Client-side authentication and cart providers
  lib/api.ts               API fetch helper
  package.json             Frontend scripts and dependencies
docs/
  PROJECT_IMPLEMENTATION.md Phase-by-phase implementation checklist
render.yaml                Render backend service blueprint
documentation.md           This project guide
```

## Local Development

### Prerequisites

- Python version compatible with the project's pinned backend dependencies.
- Node.js and npm compatible with the installed Next.js version.
- PostgreSQL with the pgvector extension, or a configured Neon PostgreSQL database.
- Optional service credentials for Gemini, Stripe, Resend, and Cloudinary.

### 1. Configure the backend

In PowerShell:

```powershell
cd Backend
python -m venv venv
.\venv\Scripts\Activate.ps1
Copy-Item .env.example .env
python -m pip install -r requirements.txt
python -m pip install -r requirements-dev.txt
```

Edit `Backend/.env` with a database URL, a strong `JWT_SECRET_KEY`, and the appropriate local service settings. For local development, the frontend origin is normally `http://localhost:3000`. Do not use production credentials in a shared development environment.

Apply migrations and start the API from the `Backend` directory:

```powershell
python -m alembic upgrade head
uvicorn app.main:app --reload
```

The local API is available at `http://localhost:8000`; Swagger UI is at `http://localhost:8000/docs`.

### 2. Configure the frontend

In a second terminal:

```powershell
cd Frontend
npm ci
Copy-Item .env.example .env
```

Set `NEXT_PUBLIC_API_URL=http://localhost:8000`, then run:

```powershell
npm run dev
```

The local storefront is available at `http://localhost:3000`.

### 3. Seed demo data

After migrations and service configuration:

```powershell
cd Backend
python scripts/seed.py
```

The script creates sample customer/admin users, categories, products, variants, and attempts to generate product embeddings when a Gemini key is configured. Embedding generation is skipped with a warning if the key is not configured.

### Useful commands

Run backend tests:

```powershell
cd Backend
python -m pytest test -q
```

Run Ruff:

```powershell
cd Backend
python -m ruff check app test
```

Run frontend lint and production build:

```powershell
cd Frontend
npm run lint
npm run build
```

Create and apply a database migration after changing models:

```powershell
cd Backend
python -m alembic revision --autogenerate -m "describe the schema change"
python -m alembic upgrade head
```

Review autogenerated migrations before applying them, especially changes to existing production data.

## Configuration Reference

Use the example files as templates: `Backend/.env.example` and `Frontend/.env.example`. The exact set required depends on which integrations are enabled.

| Variable | Service | Description |
|---|---|---|
| `DATABASE_URL` | Backend | Async PostgreSQL connection URL; production uses SSL |
| `JWT_SECRET_KEY` | Backend | Secret used to sign access and refresh tokens |
| `JWT_ALGORITHM` | Backend | JWT signing algorithm; defaults to HS256 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Backend | Access-token lifetime |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Backend | Refresh-token lifetime |
| `FRONTEND_URL` | Backend | Exact storefront origin for CORS and checkout redirects |
| `COOKIE_SECURE` | Backend | Set true for HTTPS production |
| `COOKIE_SAMESITE` | Backend | Use `none` for cross-site HTTPS cookies; otherwise use the appropriate same-site setting |
| `STRIPE_SECRET_KEY` | Backend | Stripe server-side API key |
| `STRIPE_WEBHOOK_SECRET` | Backend | Stripe webhook signing secret |
| `LOCAL_PAYMENT_WEBHOOK_SECRET` | Backend | HMAC key for the local sandbox webhook |
| `GEMINI_API_KEY` | Backend | Gemini embedding and assistant API access |
| `GROQ_API_KEY` | Backend | Present in the environment template for optional/provider experiments |
| `RESEND_API_KEY` | Backend | Resend API access for order confirmation email |
| `CLOUDINARY_CLOUD_NAME` | Backend | Cloudinary account name |
| `CLOUDINARY_API_KEY` | Backend | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Backend | Cloudinary API secret |
| `NEXT_PUBLIC_API_URL` | Frontend | Public base URL of the deployed FastAPI API |
| `NEXT_PUBLIC_SITE_URL` | Frontend | Public storefront origin |
| `NEXT_PUBLIC_FORMSPREE_URL` | Frontend | Form endpoint for the contact form |

Never put private credentials in variables prefixed with `NEXT_PUBLIC_`; those values are exposed to browser code.

## Deployment

The project has a Render Blueprint in `render.yaml` and a Vercel configuration in `Frontend/vercel.json`. The project owner reports that both the frontend and backend are deployed and working. Deployment URLs are not stored in this repository; add the public URLs below before sharing this document externally:

- Storefront: `<add deployed Vercel URL>`
- API: `<add deployed backend URL>`
- API documentation: `<backend URL>/docs`

### Render backend

The Render configuration uses `Backend` as the service root, installs `requirements.txt`, applies Alembic migrations during the build, and starts Uvicorn. Configure the service's environment variables in Render's dashboard; the Blueprint intentionally marks private values as externally supplied.

Before each production release, confirm:

1. `DATABASE_URL` points to the intended production database.
2. `FRONTEND_URL` matches the exact Vercel origin.
3. `JWT_SECRET_KEY`, Stripe secrets, Gemini key, and Resend key are set securely.
4. `COOKIE_SECURE=true` and the cookie SameSite policy matches the cross-origin setup.
5. The deployment's migrations complete and `/health` reports database connectivity and pgvector.

### Vercel frontend

Set `NEXT_PUBLIC_API_URL` to the backend's public HTTPS URL and `NEXT_PUBLIC_SITE_URL` to the storefront's public URL. Set any contact form endpoint in the Vercel environment as well. Rebuild after changing environment variables.

After deployment, test registration/login, guest and signed-in carts, checkout redirects, and credentialed API calls in a real browser. A successful frontend page load alone does not verify cookie/CORS behavior or payment webhook configuration.

## Testing and Quality

The backend tests cover health behavior, authentication/dependencies, catalog/cart validation, exception responses, AI search/prompt behavior, checkout locking/query behavior, and payment signature handling. The test suite is run with pytest and HTTPX's ASGI transport.

Frontend quality checks use ESLint, TypeScript checks included in the Next.js build, and `npm run build`.

The tests do not replace sandbox verification. Before a production launch, also validate real Stripe test-mode webhooks, local-payment demo behavior, email delivery, cloud image upload, and database migrations against a staging database.

## Known Scope and Operational Considerations

- The local JazzCash/EasyPaisa flow is a signed demonstration simulator; real merchant integrations require provider credentials and provider-specific protocol implementation.
- Gemini calls depend on API access, quota, and model availability. AI endpoints should be monitored for provider errors and latency.
- Render free-tier services may cold-start. The storefront displays a notice; the backend also reports per-request timing through `X-Process-Time`.
- The seed catalog is intentionally small demonstration data, not a production product feed.
- Search depends on product embeddings being generated. Keyword search remains available as a fallback when embeddings are absent.
- An in-memory cache is process-local; entries are not shared across multiple backend instances and are cleared on restart.
- The order expiry helper is invoked while processing checkout, so a separate scheduled worker is needed if expiry must run independently of subsequent checkouts.
- Review Alembic history before fresh production setup: the repository contains multiple HNSW index revisions that should be consolidated in a future migration cleanup.
- The roadmap is in `docs/PROJECT_IMPLEMENTATION.md`; this document describes the current implementation rather than promising every future roadmap item.

## Project Status

The project owner reports that the deployed frontend and backend are working. Local verification has included a passing Next.js production build and backend pytest suite during project review. Re-run the commands in [Useful commands](#useful-commands) against the current checkout and verify production workflows after any deployment or schema change.

## Contact and Contributions

For business or customer inquiries, use the storefront's `/contact` page. For development contributions:

1. Create a focused feature branch.
2. Keep secrets and personal/customer data out of commits.
3. Add or update tests for behavioral changes.
4. Run backend tests, Ruff, frontend lint, and the production build.
5. Include migration notes for database changes.
