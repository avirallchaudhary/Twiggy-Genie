# Twiggy Genie

**AI-Powered Conversational Food Ordering Platform**

*Discover food. Talk naturally. Order intelligently.*

## Judge Quick Start

### Live Demo — No Password Required

1. Open [https://twiggy-genie-pink-three.vercel.app/](https://twiggy-genie-pink-three.vercel.app/) and open `/genie` (**Try Genie free**) or `/account` (**Sign in**).
2. Click **Try Judge Demo**.
3. No signup, email or password is required.

### AI Usage Log

[Read AI Usage Log](docs/AI_USAGE_LOG.md)

Documents the AI tools used during runtime and development, their roles, human review responsibilities, verification methods, and corrections made during development.

---

- **Live Production URL:** [https://twiggy-genie-pink-three.vercel.app/](https://twiggy-genie-pink-three.vercel.app/) (`main` branch)
- **Public Evaluation Dashboard:** `/evaluations`
- **External AI / MCP Setup Guide:** `/connect-ai`
- **Judge Walkthrough:** [docs/JUDGE_GUIDE.md](docs/JUDGE_GUIDE.md)

---

## Overview

Traditional food ordering platforms require users to manually search restaurants, browse menus, apply filters, compare prices, and manage carts across multiple screens.

**Twiggy Genie** adds a conversational discovery and ordering layer powered by **Google Gemini** and the **Model Context Protocol (MCP)** alongside a full e-commerce storefront. Users can browse restaurants and dishes normally or ask Genie in plain English or Hinglish to search, check dietary and allergen rules, manage their cart, preview bills, and place or track orders.

All safety rules (allergens, diet preferences, budget limits, prompt-injection filtering, and order confirmation checks) are enforced deterministically in TypeScript on the server rather than relying solely on LLM prompts.

---

## Competition Context

Twiggy Genie was built for an AI/food-tech engineering challenge focused on:

- Restaurant and dish discovery with multi-filter search
- Conversational AI ordering with visible tool execution
- Remote MCP server integration with user-scoped tools
- Transaction-safe cart and order lifecycle management
- Deterministic dietary and allergen safety guardrails
- Automated evaluation and regression testing

---

## Development Journey

1. **Problem & Domain Modeling** — Defined shared TypeScript types for user profiles (diet, allergens, city, budget), restaurants, dishes, carts, confirmations, and orders.
2. **Customer Storefront** — Built the Next.js App Router storefront (`/`, `/search`, `/genie`, `/cart`, `/checkout`, `/orders`, `/account`, `/verify-email`) with Tailwind CSS and Motion animations.
3. **Discovery & Relevance** — Implemented restaurant/dish search with city scoping, cuisine/diet/allergen/budget filters, and ranking that prioritizes direct dish matches over restaurant-only matches.
4. **PostgreSQL Persistence** — Built a `pg` database layer compatible with Supabase PostgreSQL (`db/schema.sql`) with strict TLS verification (`PG_CA_CERT`) and parameterized queries.
5. **Authentication & Verification** — Implemented `bcryptjs` password hashing, HMAC-SHA256 signed sessions, email verification tokens via Resend, and PostgreSQL-backed rate limiting.
6. **Gemini Tool Calling** — Built a hand-written multi-round tool-calling loop (`lib/agent.ts`) using Google Gemini (`gemini-3.5-flash-lite` via SSE streaming) with request timeouts and a local guided fallback when `GEMINI_API_KEY` is absent or rate-limited.
7. **Remote MCP Server** — Added a stateless Streamable HTTP MCP server at `/mcp` using `@modelcontextprotocol/sdk` with Bearer authentication and 8 user-scoped tools.
8. **Transaction-Safe Checkout** — Implemented `preview_order` (10-minute SHA-256 cart-bound confirmation) and atomic `place_order` consumption with explicit re-confirmation above Rs 2,000.
9. **Deterministic Guardrails** — Enforced allergen exclusion, diet rules (`veg`, `jain`, `eggetarian`, `nonveg`), closed-restaurant blocks, single-restaurant cart rules, and prompt-injection stripping in code.
10. **Automated Evals & Regression** — Added unit tests (`node --test`), an MCP integration suite, a 40-intent evaluation harness, and Playwright end-to-end/responsive QA scripts.
11. **Iterative UX & Search Fixes** — Refined dish-first food image mapping, curated collections, safe Markdown rendering in chat, cart quantity caps, and responsive layouts across mobile, tablet, and desktop.
12. **Security & QA Audit** — Hardened open-redirect validation, production CSP headers, evaluation/demo endpoint guards, and verified zero secret exposure prior to publishing.

---

## Architecture

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Motion
- **Backend:** Next.js Route Handlers & Node.js
- **Database:** Supabase PostgreSQL (`pg`)
- **AI:** Google Gemini API (`gemini-3.5-flash-lite` SSE streaming) with multi-round tool calling & guided fallback
- **Agent Integration:** `@modelcontextprotocol/sdk` (stateless Streamable HTTP at `/mcp`)
- **Authentication:** HMAC-SHA256 signed cookies/bearer tokens, `bcryptjs`, Resend email verification
- **Testing:** Node.js built-in test runner (`node --test`), Playwright, ESLint, TypeScript, custom MCP & eval scripts

```mermaid
flowchart LR
  User["User (Browser)"] --> Frontend["Next.js App Router UI"]
  Frontend --> ChatAPI["Genie API (/api/chat SSE)"]
  Frontend --> RestAPI["Commerce APIs (/api/search, /cart, /orders)"]
  ChatAPI --> Agent["Agent Loop (lib/agent.ts)"]
  Agent --> Gemini["Google Gemini API"]
  Agent --> Core["Shared Core Library (lib/search, cart, orders, guardrails)"]
  RestAPI --> Core

  MCPClient["External MCP Client"] --> MCP["Remote MCP Server (/mcp)"]
  MCP --> MCPTools["8 User-Scoped MCP Tools"]
  MCPTools --> Core

  Core --> DB["Supabase PostgreSQL (pg)"]
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for data models, order confirmation flow, and design trade-offs.

---

## Eight MCP Tools (`/mcp`)

The remote MCP server runs over stateless Streamable HTTP and requires `Authorization: Bearer <token>`.

### Obtaining an Evaluation Token (`POST /api/eval/token`)

Request a scoped evaluation bearer token by posting a profile JSON body (no auth header required):

```bash
curl -X POST https://twiggy-genie-pink-three.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Response (`200 OK`):

```json
{
  "token": "<valid MCP bearer token>"
}
```

Pass the returned token to any Streamable HTTP MCP client connecting to `/mcp`:

```http
Authorization: Bearer <valid MCP bearer token>
```

#### Claude Desktop / Cursor MCP Configuration Example

For MCP clients with native Streamable HTTP support (e.g., Cursor):

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggy-genie-pink-three.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <valid MCP bearer token>"
      }
    }
  }
}
```

For Claude Desktop (`claude_desktop_config.json`) using `mcp-remote`:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://twiggy-genie-pink-three.vercel.app/mcp",
        "--header",
        "Authorization: Bearer <valid MCP bearer token>"
      ]
    }
  }
}
```

See `/connect-ai` in the app for an interactive setup guide.

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Filter restaurants by city, cuisine, veg availability, price band, rating, open status, or query; strips prompt injections from descriptions. |
| `get_menu` | Return deduplicated restaurant dishes with ETA and `not_orderable` flags + plain reasons for the user's diet/allergens. |
| `add_to_cart` | Add a dish to the user's cart after enforcing diet, allergen, quantity cap (1–50), closed-restaurant, and single-restaurant rules. |
| `view_cart` | Return itemised cart contents, subtotal, and budget warnings. |
| `preview_order` | Generate a 10-minute `confirmation_id` bound to a SHA-256 hash of the exact cart contents and itemised bill. |
| `place_order` | Atomically place an order using a valid, unexpired `confirmation_id` (requires explicit `reconfirm_over_limit` above Rs 2,000). |
| `track_order` | Return the order's current simulated lifecycle status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) and ETA. |
| `cancel_order` | Cancel an order only while in `PLACED` or `ACCEPTED` status. |

---

## Feature Highlights

- **Conversational Discovery & Ordering:** Natural-language English and Hinglish chat with live SSE token streaming, visible tool-call traces, and canonical text-to-card synchronization (`lib/card-sync.ts`) so rendered dish cards always match Genie's response.
- **Canonical Prices & Budget Enforcement:** Dish prices, restaurant headers, and `"Under your budget"` badges are derived from canonical database/tool results and the active turn budget, never generated text.
- **Multi-Filter Search & Jain Metadata Filtering:** Search across `120` restaurants and `3,000` dishes with canonical `jain_friendly` metadata filtering, veg/egg/non-veg filters, allergen exclusion, cuisine, rating, spice, ETA, and price filters.
- **Deterministic Safety & Hard Budget Guardrails:** Server-side TypeScript enforcement for peanut, chicken/non-veg, Jain, allergen, closed-restaurant, single-restaurant cart, hard checkout budget limits (never bypassed by the `> ₹2,000` reconfirmation checkbox), and `> ₹2,000` explicit re-confirmation across both REST APIs and all `8` remote MCP tools.
- **Curated Collections & Order Lifecycle:** Curated discovery presets synced with URL query state, single-restaurant carts, preview-before-place SHA-256 confirmation, live status tracking, and stage-gated cancellation.
- **Remote MCP & Live Deployment:** Stateless Streamable HTTP MCP server at `https://twiggy-genie-pink-three.vercel.app/mcp` (`8` user-scoped tools) with public scoped token issuance at `https://twiggy-genie-pink-three.vercel.app/api/eval/token`, deployed live at [https://twiggy-genie-pink-three.vercel.app/](https://twiggy-genie-pink-three.vercel.app/).
- **Responsive UI:** Verified across `360×800`, `390×844`, `430×932`, and `1440×900` viewports, including reversible mobile hero scroll transitions and mobile Genie thread controls.

---

## Technology Stack

| Category | Technology |
| --- | --- |
| Framework | Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `^5` |
| Styling & Motion | Tailwind CSS `4.3.3`, Motion `^15.0.3` |
| Validation | Zod `^4.6.7` |
| Database | PostgreSQL (`pg` `^8.23.1`) on Supabase |
| AI & MCP | Google Gemini API, `@modelcontextprotocol/sdk` `^1.32.3` |
| Auth & Security | `bcryptjs` `^3.0.3`, Node `crypto` (HMAC-SHA256), PostgreSQL-backed rate limiting |
| Testing & QA | `node --test`, Playwright, ESLint `^10`, `tsc --noEmit` |

---

## Verified Project Metrics

> Note: Metrics below come from verified test and evaluation runs against the seeded dataset (`120` restaurants, `3,000` dishes, `8` MCP tools) and do not represent live production traffic.

- **AI Evaluation Runs (`node scripts/evals.ts`, saved in `evals/results.md`):**
  - Latest 55-intent end-to-end suite (`40` dataset intents + `15` edge cases, `2026-12-25`): **54/55 passed (98.2%)**, **5.7** average tool calls, **7,983 ms** average latency (`evals/results.json`), **Rs 0** cost (Gemini free tier); all peanut-allergy checks passed, and the single failure is Intent `#34` (`0` qualifying vegetarian, tree-nut-free dessert under `₹150` in open Hyderabad restaurants).
  - Historical live Gemini-only vs. demo fallback benchmarks: live Gemini (`n=7` paced): median **280 ms** API start, **2,161 ms** first token, **3,227 ms** total; demo fallback (`n=10`): median **264 ms** API start, **665 ms** first token, **1,609 ms** total.
- **Latest Verification Suite:**
  - Unit tests (`npm test`): **115/115 passed** across **35** suites
  - MCP regression (`node scripts/test-mcp.ts`): **14/14 passed**
  - Static checks: `npm run lint` passed, `npx tsc --noEmit` passed, `npm run build` passed

### Feature Completion Status

| Area | Status | Notes |
| --- | --- | --- |
| **M1** Auth & Profiles (`veg`, `jain`, `eggetarian`, `nonveg`, allergens, city, budget) | COMPLETE | PostgreSQL-backed sessions, email verification, user isolation |
| **M2** Commerce API (search, filters, menus, cart, 5-stage order lifecycle) | COMPLETE | Deduplicated menus, closed-restaurant enforcement |
| **M3** Remote MCP (`/mcp`, Bearer auth, 8 tools, confirmation ID) | COMPLETE | Stateless Streamable HTTP via `@modelcontextprotocol/sdk` |
| **M4** Genie Chat (multi-turn, clarification, live cart, confirmation) | COMPLETE | SSE token streaming + persisted `chat_conversations`/`chat_messages` |
| **M5** Guardrails (allergens, diet, budget, `>₹2,000` double confirm, prompt-injection strip) | COMPLETE | Enforced deterministically in TypeScript + Indian currency parsing |
| **M6** Evaluation Harness (`scripts/evals.ts`, `evals/results.md`) | COMPLETE | 55 end-to-end intents (40 base + 15 edge cases) |
| **Bonus:** Streaming, Hinglish, Order Tracking, Group Ordering | COMPLETE | Persisted group orders at `/group` & `/group/[token]` |
| **Bonus:** Voice Ordering (1.8s silence auto-send) | PARTIAL | UI & simulated browser verified; physical mic hardware requires manual browser test |
| **Bonus:** Preference Memory Opt-Out | PARTIAL | Order-history recommendations persisted; opt-out toggle is process-local in-memory |
| **Bonus:** Weather-Based Suggestions | MISSING | Not implemented (off-topic weather queries are politely declined) |

See [docs/TESTING.md](docs/TESTING.md) for how to run each suite.

---

## Security & Reliability

- HMAC-SHA256 session tokens with `crypto.timingSafeEqual` and `HttpOnly`, `SameSite=Lax` cookies
- `bcryptjs` password hashing and single-use email verification tokens
- PostgreSQL-backed rate limiting across signup, login, verification, resend, demo, and eval endpoints
- Parameterized SQL queries and strict user ownership scoping on all API and MCP operations
- Atomic confirmation consumption and transaction-safe order placement
- Production CSP headers (no `'unsafe-eval'`), open-redirect validation, and PostgreSQL SSL verification (`PG_CA_CERT`)

See [docs/SECURITY.md](docs/SECURITY.md) for details.

---

## Installation Guide

### Prerequisites
- Node.js 20+ and npm
- A Supabase / PostgreSQL database (optional for local dev; required in production)

### Setup & Commands

```bash
# 1. Clone the repository
git clone https://github.com/avirallchaudhary/Twiggy-Genie.git
cd Twiggy-Genie

# 2. Install dependencies
npm install

# 3. Configure local environment variables (use placeholders / your own keys)
cp .env.example .env.local

# 4. Apply database schema to your PostgreSQL instance
# Run db/schema.sql in your Supabase SQL Editor or via psql

# 5. Start the development server
npm run dev
```

Verification commands:

```bash
npm test            # Run unit test suites (node --test tests/*.test.ts)
npm run lint        # Run ESLint
npx tsc --noEmit    # Run TypeScript type check
npm run build       # Build production bundle
```

---

## Environment Variables

See [.env.example](.env.example) for the full template. Never commit `.env.local` or real credentials.

| Variable | Scope | Description |
| --- | --- | --- |
| `DATABASE_URL` | Server-only | PostgreSQL connection string (`YOUR_DATABASE_URL`) |
| `PG_CA_CERT` | Server-only | Optional PEM CA certificate for PostgreSQL TLS verification |
| `AUTH_SECRET` | Server-only | Secret used to sign HMAC-SHA256 session/bearer tokens (`YOUR_AUTH_SECRET`) |
| `GEMINI_API_KEY` | Server-only | Google Gemini API key (`YOUR_GEMINI_API_KEY`) |
| `EVAL_SECRET` | Server-only | Optional legacy variable (not required by `POST /api/eval/token`) |
| `RESEND_API_KEY` | Server-only | Resend API key for verification emails |
| `EMAIL_FROM` | Server-only | Sender address for verification emails |
| `ENABLE_DEMO_AUTH` | Server-only | Feature flag (`true`/`false`) for one-click demo authentication |
| `ADMIN_EMAILS` | Server-only | Comma-separated admin emails for `/admin/evals` |
| `TRUST_PROXY` | Server-only | Set `true` behind a trusted reverse proxy for client IP extraction |
| `NEXT_PUBLIC_APP_URL` | Public | Canonical app URL used when building verification links |

---

## Project Structure

```text
├── app/                # Next.js App Router pages, API routes, and /mcp endpoint
├── components/         # UI components (header, search, Genie chat, cart, checkout, orders, account)
├── data/               # Dataset files (restaurants.json, dishes.json, intents.json)
├── db/                 # PostgreSQL schema (schema.sql)
├── docs/               # Architecture, testing, and security documentation
├── evals/              # Saved evaluation reports (results.md, results.json)
├── lib/                # Core commerce logic, guardrails, Gemini agent, MCP server, auth, store
├── public/images/food/ # Local category photography assets
├── scripts/            # MCP regression (test-mcp.ts) and evaluation runner (evals.ts)
└── tests/              # Unit test suites (node --test)
```

---

## Roadmap & Current Limitations

- **Supported Cities:** `Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Pune`, `Chennai`. Unsupported cities are rejected by both the UI and APIs.
- **Judge Demo Login:** Click **Try Judge Demo** on `/genie` or `/account` when `ENABLE_DEMO_AUTH=true` to start an isolated `@demo.local` session (disabled by default in `NODE_ENV=production`).
- **Known Dataset & Scope Limitations:**
  - The seeded dataset (`120` restaurants, `3,000` dishes) has `0` `pizza` or `coffee` items, `0` `Biryani`/`Healthy`/`Seafood` dishes in `Bengaluru` and `Pune` (`Biryani`, `Healthy`, and `Seafood` dishes are in Mumbai, Chennai, Hyderabad, and with Healthy/Seafood in Delhi), and `0` qualifying vegetarian, tree-nut-free dessert under `₹150` in open `Hyderabad` restaurants (Intent `#34`). Redundant same-price `(Regular)` duplicates are collapsed cleanly in menu/search views while keeping distinct size/price variants.
  - External 15-task hidden contest evaluation and live physical microphone hardware capture are unverified locally.
  - Broad budget-only English prompts in live Gemini mode inspect up to 3 top-rated restaurants before stopping if none have items within budget; at `360px` mobile width on `/genie`, the bottom composer `Send` button clips slightly at the right edge while header controls fit cleanly.
- **Production & Docs:** Deployed on Vercel Production (`main` branch) with Supabase PostgreSQL. See [docs/EVALUATION.md](docs/EVALUATION.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/TEST_EVIDENCE.md](docs/TEST_EVIDENCE.md), and [docs/JUDGE_GUIDE.md](docs/JUDGE_GUIDE.md).
- **Commercial readiness:** Operating as a commercial service would require live restaurant onboarding, payment/refund gateway integration, real-time delivery partner dispatch, and production observability.

---

## AI Usage Disclosure

- **AI-assisted development:** Used AI coding assistants to scaffold Next.js boilerplate, TypeScript API routes, UI components, unit/Playwright test harnesses, and documentation.
- **Human verification & deterministic logic:** Verified dataset contents, MCP tool schemas, authentication/session security, and SQL queries directly; enforced all dietary, allergen, budget, prompt-injection, and order-confirmation rules in deterministic TypeScript code rather than relying solely on LLM prompts.

---

## Screenshots & Live Demo

- **Live Production App:** [https://twiggy-genie-pink-three.vercel.app/](https://twiggy-genie-pink-three.vercel.app/)
- **Connect AI / MCP Setup:** [https://twiggy-genie-pink-three.vercel.app/connect-ai](https://twiggy-genie-pink-three.vercel.app/connect-ai)
- **Evaluation Dashboard:** [https://twiggy-genie-pink-three.vercel.app/evaluations](https://twiggy-genie-pink-three.vercel.app/evaluations)
- **Assets:** Local food category photography is stored under `public/images/food/` and official brand artwork under `public/branding/`.

---

## Author

- GitHub: [https://github.com/avirallchaudhary](https://github.com/avirallchaudhary)
