# Smart eCommerce

A modern eCommerce platform built with **Next.js** and **FastAPI**, designed for a fast, responsive shopping experience and AI-powered features.

## Features

- Browse products and view product details
- Search and filter the catalog
- Manage a shopping cart and checkout flow
- Responsive Next.js storefront
- Fast REST API powered by FastAPI
- Ready to extend with recommendations and other AI features

## Tech Stack

- **Frontend:** Next.js, React, TypeScript
- **Backend:** FastAPI, Python
- **API documentation:** OpenAPI / Swagger UI

## Getting Started

### Backend

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment, then install dependencies and start the API:

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`; interactive documentation is at `http://localhost:8000/docs`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Configure the frontend's API base URL to point to the running backend.

> Update the folder names and commands above if your project uses a different structure.
