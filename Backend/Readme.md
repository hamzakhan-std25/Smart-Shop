
## Run the Server with Uvicorn

Use Uvicorn to serve the application locally:
• Development mode (auto-reloads on code changes):

### bash

uvicorn main:app --reload

Use code with caution.
(Alternatively, FastAPI's built-in CLI runs fastapi dev main.py.)
• Production mode (no reload, binds to all network interfaces):

### bash

uvicorn main:app --host 0.0.0.0 --port 8000

Use code with caution.
(Or use fastapi run main.py.)

## Verify & Test

Once running, open your browser to:

• API Root: http://127.0.0.1:8000

• Interactive Swagger Docs:  http://127.0.0.1:8000/docs (auto-generated for testing endpoints)