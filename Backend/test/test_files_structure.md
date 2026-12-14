test/
│   ├── conftest.py          # Shared AsyncClient & test DB setup (loaded automatically)
│   ├── test_main.py         # Health check & app startup
│   ├── test_auth.py         # Signup, login, JWT verification
│   ├── test_products.py     # Catalog listing, search, admin creation
│   └── test_cart.py         # Add to cart, stock checks, totals