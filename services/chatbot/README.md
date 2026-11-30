# Universal Herbal CRM chatbot (Python + Google Gemini)

A small FastAPI service that answers CRM questions from the **same PostgreSQL
database as the NestJS API**. The Next.js web app talks to it through the BFF at
`POST /api/crm/chat`; the browser never sees the Google key or the database.

## What it can answer

- **"Where is my order UH-2611-101?"** → status, payment status, total, expected
  delivery date, destination, line items and payment reference from `orders`,
  `order_items` and `payments`.
- **"Where is my order?"** (no number) → the five most recent orders from the
  database, then asks which one to open.
- "Find customer meera@example.com" → customer profile and recent orders.
- "Show low stock products", "How many orders are pending?", workspace details.

Every lookup is a fixed, read-only SQL query. The model cannot run arbitrary SQL.

## Setup

```bash
cd services/chatbot
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Open `.env` and set:

- `GOOGLE_API_KEY` — a Gemini API key from
  <https://aistudio.google.com/app/apikey>. The key is only read by the Python
  process.
- `DATABASE_URL` — the same PostgreSQL URL the API uses.
- `CHATBOT_API_KEY` — a long random string shared with the Next.js BFF.

`GEMINI_MODEL` defaults to `gemini-2.5-flash`; any Gemini model with function
calling support works.

VS Code/Pylance is pointed at this `.venv` by the repo's `.vscode/settings.json`
and `services/chatbot/pyrightconfig.json`, so `fastapi` and the other imports
resolve after `pip install -r requirements.txt`. If Pylance still shows
`reportMissingImports`, run **Python: Select Interpreter** and choose
`services/chatbot/.venv`.

> If `GOOGLE_API_KEY` is empty, the service still answers questions using a
> built-in rules engine over the same database queries. The web widget keeps
> working — it just replies from `source: "rules"` instead of `"gemini"`.

## Run

From the repository root:

```bash
npm run dev:chatbot          # http://localhost:8000/docs for Swagger UI
```

Or directly:

```bash
uvicorn app.main:app --app-dir services/chatbot --reload --port 8000
```

With Docker, add `GOOGLE_API_KEY` and `CHATBOT_API_KEY` to the root `.env` and
run `docker compose up -d chatbot`.

## API

`GET /health` — status, whether Gemini is configured, and the model name.

`POST /chat`:

```json
{
  "message": "Where is my order UH-2611-101?",
  "history": [{ "role": "user", "content": "hello" }]
}
```

Response:

```json
{
  "reply": "Order UH-2611-101 for Meera Iyer is currently delivered. Payment is partial (₹434). Expected delivery: 24 Nov 2026. ...",
  "source": "gemini",
  "tools": ["find_orders", "get_order_details"]
}
```

Requests must include `X-Chatbot-Key` when `CHATBOT_API_KEY` is set.

```bash
curl -X POST http://localhost:8000/chat \
  -H 'content-type: application/json' \
  -H 'x-chatbot-key: local-dev-chatbot-secret' \
  -d '{"message":"Where is my order?"}'
```

## Tests

```bash
npm run test:chatbot
```

Unit tests cover intent extraction and order answers with mocked CRM queries,
so they run without a database or an API key.
