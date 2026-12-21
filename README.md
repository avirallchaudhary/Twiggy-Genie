# Twiggy Genie

Twiggy Genie is a food-ordering web app, commerce backend, and remote MCP server in one Next.js project.
Users can browse restaurants, filter menus, manage a cart, and place or track orders through a streaming chat UI (with English, Hinglish, and browser voice support) or via `/mcp`.
All diet, allergen, budget, prompt-injection, and order-confirmation rules are enforced in TypeScript code on the server.

**Live URL:** `<add-vercel-url-after-deploy>`

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your values (optional for local demo mode):
   ```bash
   cp .env.example .env.local
   ```
   Variables:
   - `DATABASE_URL` — Neon Postgres connection string (if omitted, uses in-memory fallback)
   - `GEMINI_API_KEY` — Gemini API key (if omitted, uses local rule-based demo mode)
   - `AUTH_SECRET` — random string for signing session/bearer tokens
3. If using Neon Postgres, run [db/schema.sql](db/schema.sql) once in the Neon SQL Editor.
4. Start the dev server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Test Logins & Eval Token

- **In the browser:** Click **Try Demo (1-click)** on the home page to start a guest session (`veg`, `Bengaluru`, budget `Rs 500`), or sign up / log in with email and password.
- **For MCP clients / automated tests:** Request a bearer token for any profile:
  ```bash
  curl -X POST http://localhost:3000/api/eval/token \
    -H "Content-Type: application/json" \
    -d '{"diet":"jain","allergens":["dairy"],"city":"Delhi","budget":500}'
  ```
  Returns `{"token": "..."}`.

## MCP Tools (`/mcp`)

The remote MCP server runs at `/mcp` over stateless Streamable HTTP and requires `Authorization: Bearer <token>`.

| Tool | Description |
| --- | --- |
| `search_restaurants` | Filter restaurants by city, cuisine, veg availability, price band, rating, open status, or query; strips prompt injections from descriptions. |
| `get_menu` | List a restaurant's deduped menu with delivery ETA and `not_orderable` + reason flags for the user's diet/allergens. |
| `add_to_cart` | Add a dish to the user's cart; enforces diet, allergen, closed-restaurant, and single-restaurant rules. |
| `view_cart` | Show itemised cart items, total, and any budget warning. |
| `preview_order` | Return an itemised bill, ETA, and a 10-minute `confirmation_id` bound to a hash of the cart. |
| `place_order` | Place an order using a valid, unexpired `confirmation_id` (requires explicit re-confirmation above Rs 2,000). |
| `track_order` | Return the order's current simulated status (`PLACED` -> `DELIVERED`) and remaining ETA. |
| `cancel_order` | Cancel an order only while in `PLACED` or `ACCEPTED` status. |

### Connecting an MCP Client

Point any Streamable HTTP MCP client to `https://<your-domain>/mcp` (or `http://localhost:3000/mcp`) with header:
```http
Authorization: Bearer <token-from-eval-or-login>
```

## Feature Status

| ID | Feature | Status | Notes |
| --- | --- | --- | --- |
| M1 | Auth + profile (bcrypt, signed token, rate limit, `/api/eval/token`) | Done | 5 failed logins / 15 min rate limit |
| M2 | Search restaurants + get menu + ETA calculation | Done | Matches cuisine and dish names; dedupes menu |
| M3 | Guardrails in code (allergens, diet, budget, prompt injection) | Done | Tested in `tests/guardrails.test.ts` |
| M4 | Single-restaurant cart + `preview_order` + `place_order` confirmation | Done | 10-min expiry + cart SHA-256 hash + >Rs 2,000 reconfirm |
| M5 | Order lifecycle simulator (`track_order`, `cancel_order`) | Done | Elapsed-time status transitions |
| M6 | Remote `/mcp` server (stateless Streamable HTTP, 8 tools) | Done | Verified with `scripts/test-mcp.ts` |
| G1 | Streaming Genie chat (`POST /api/chat` SSE + tool trace + cards) | Done | 8-round Gemini loop + demo fallback |
| G2 | Shopping-app UI, desktop/mobile cart panel, Motion animations | Done | Amazon-style light theme |
| G3 | Hinglish + Web Speech API voice input/output | Partial | Voice relies on browser Web Speech API |
| Bonus | `/evals` dashboard + city-scoped usual-order memory | Done | 55-case eval suite |

## Evals

Run the eval suite against a running server (`npm run dev` or `npm start`):
```bash
node scripts/evals.ts
```

Latest results ([evals/results.md](evals/results.md)):
- **Task success rate:** 98.2% (54 / 55 passed)
- **Constraint violations:** 1 (Intent `#34` — honest dataset limit below)
- **Average tool calls:** 5.7
- **Average latency:** 683 ms
- **Estimated LLM cost:** Rs 0 (demo mode)

View the formatted table in the app at `/evals`.

## AI Usage Log

- **Used AI for:** Scaffolding Next.js boilerplate, writing TypeScript types/API handlers, drafting unit tests and the 55-case eval runner, and building React UI components with Motion.
- **Checked myself:** Verified every dataset field (`restaurants.json`, `dishes.json`, `intents.json`), tested `/mcp` end to end with a real MCP client, tested budget prompts live, and audited auth/SQL/headers.
- **Chose not to use AI for:** Kept all guardrail rules (allergens, diet, budget, prompt-injection regexes, confirmation hash, and order state checks) in deterministic TypeScript instead of relying on LLM prompts.

## Known Limits

- **No `GEMINI_API_KEY`:** Chat runs in rule-based demo mode (handles search, budget, menu, cart, preview, place, track, cancel in English and Hinglish, not open-ended conversation).
- **No `DATABASE_URL`:** Store falls back to process-local memory; data resets on restart and does not persist across serverless instances until Neon Postgres is connected.
- **Dataset limit (`#34`):** `data/dishes.json` has zero veg, tree-nut-free dishes priced at Rs 150 or less in open Hyderabad restaurants, so intent `#34` fails honestly.
