# Smart Shop

Smart Shop is a full-stack apparel e-commerce application with a responsive storefront, inventory-aware checkout, payment integrations, and AI-assisted product search and shopping.

> **Full documentation:** See [documentation.md](./documentation.md) for the architecture, API reference, data model, configuration, local setup, deployment, testing, and operational notes.

## Features

- Browse featured apparel, categories, paginated product listings, and product details.
- Filter and sort products by category, price, stock, and sort order.
- Select product size/color variants and check current stock.
- Persist guest carts in the browser and authenticated carts in PostgreSQL.
- Merge guest cart items into the signed-in user's cart with stock-aware quantity caps.
- Reserve inventory transactionally during checkout and preserve order-item snapshots.
- Pay with Stripe Checkout or try the signed local-payment demo flow.
- View order status, payment method, and receipt items.
- Search through keyword and vector similarity with Reciprocal Rank Fusion.
- Ask the AI concierge for streaming, catalog-grounded product recommendations.
- Manage users, products, categories, variants, and inventory in the admin panel.

## Technology

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS, Lucide React
- **Backend:** FastAPI, Python, Pydantic
- **Database:** PostgreSQL, async SQLAlchemy, Alembic, pgvector
- **Authentication:** JWT access/refresh tokens in HTTP-only cookies
- **Payments and services:** Stripe, local-payment simulator, Gemini, Resend, Cloudinary
- **Hosting:** Vercel frontend and Render backend

## Run Locally

### Requirements

- Python and pip
- Node.js and npm
- PostgreSQL with pgvector, or a configured Neon PostgreSQL database
- Service keys as needed for AI, payments, email, and image uploads

### Backend

In PowerShell:

```powershell
cd Backend
python -m venv venv
.\venv\Scripts\Activate.ps1
Copy-Item .env.example .env
python -m pip install -r requirements.txt
```

Set `DATABASE_URL` and a strong `JWT_SECRET_KEY` in `Backend/.env`. Configure `FRONTEND_URL` for the local storefront (`http://localhost:3000`) and add integration credentials as needed. Then run:

```powershell
python -m alembic upgrade head
uvicorn app.main:app --reload
```

The API runs at `http://localhost:8000`.

### Frontend

Open another PowerShell terminal:

```powershell
cd Frontend
npm ci
Copy-Item .env.example .env
```

Set `NEXT_PUBLIC_API_URL=http://localhost:8000` in `Frontend/.env`, then start Next.js:

```powershell
npm run dev
```

The storefront runs at `http://localhost:3000`.

### Seed demo data

After configuring the database and running migrations:

```powershell
cd Backend
python scripts/seed.py
```

The seed script creates demo users and sample catalog records. It can generate product embeddings when a Gemini API key is configured. Change/remove demo account defaults before using the database publicly.

## API and Admin

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- Health check: `http://localhost:8000/health`
- Admin interface: `http://localhost:8000/admin`

Main API groups include authentication (`/api/v1/auth`), catalog (`/api/v1/products`, `/api/v1/categories`), cart (`/api/v1/cart`), checkout and orders (`/api/v1/checkout`, `/api/v1/orders`), payment webhooks, and AI chat (`/api/v1/chat/stream`).

## Quality Checks

```powershell
cd Backend
python -m pip install -r requirements-dev.txt
python -m pytest test -q
python -m ruff check app test
```

```powershell
cd Frontend
npm run lint
npm run build
```

## Deployment

The repository includes [render.yaml](./render.yaml) for the backend and [Frontend/vercel.json](./Frontend/vercel.json) for the frontend. The project owner reports that both applications are deployed and working. Set production URLs and secrets in the Render and Vercel dashboards; do not commit `.env` files or credentials.

## Important Notes

- The local JazzCash/EasyPaisa flow is a signed demo simulator, not a live merchant integration.
- AI features require valid provider access and can be affected by external API availability or quotas.
- For cross-origin production authentication, configure the exact frontend origin, HTTPS cookies, and compatible SameSite settings.
- The seed catalog is illustrative and should be replaced with real product data before operating a store.

## Contributing

Use focused feature branches, keep credentials and customer data out of commits, add tests for behavior changes, and include migration notes for schema changes. See [documentation.md](./documentation.md) for detailed development and deployment guidance.
