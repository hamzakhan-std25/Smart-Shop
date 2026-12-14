
# Backend Setup

This backend is built with FastAPI and served with Uvicorn.

## Prerequisites

- Python 3.10 or newer
- `pip`

## Installation

Create and activate a virtual environment:

```powershell
python -m venv venv
.\venv\Scripts\Activate
```

Install the project dependencies:

```bash
pip install -r requirements.txt
```

## Running the Server

### Development

Run the server with auto-reload enabled:

### bash
```bash
uvicorn app.main:app --reload

```
Alternatively, use the FastAPI CLI:

Use code with caution. (Or use fastapi run main.py.)


### Production

Start the server on all network interfaces:

### bash

 ```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```

Alternatively:

```bash
fastapi run main.py
```

## Verify the Server

Once the server is running, open:

- API root: http://127.0.0.1:8000
- Interactive Swagger documentation: http://127.0.0.1:8000/docs
- Alternative ReDoc documentation: http://127.0.0.1:8000/redoc


# Update models and migrate database cmd
## run the following commands after update models   
```bash
 - python -m alembic revision --autogenerate -m "create users table"
```
```bash
 - python -m alembic upgrade head
```