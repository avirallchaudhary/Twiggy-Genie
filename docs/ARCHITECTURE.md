# Architecture

## System Design

Twiggy Genie separates transport layers (Web UI, REST APIs, and the `/mcp` server) from business rules by routing all operations through a shared TypeScript core library in `lib/`.

- **Shared Core (`lib/search.ts`, `lib/cart.ts`, `lib/orders.ts`, `lib/guardrails.ts`):** Enforces dietary rules, allergen exclusions, budget warnings, quantity caps, single-restaurant cart rules, and confirmation validation in one place.
- **Genie Agent (`lib/agent.ts`, `lib/tools.ts`, `lib/prompt.ts`):** Runs up to 8 tool-calling rounds against Google Gemini (`gemini-2.5-flash`) with `AbortSignal` timeouts, falling back to deterministic guided mode when `GEMINI_API_KEY` is absent or unavailable.
- **Remote MCP Server (`app/mcp/route.ts`, `lib/mcp-server.ts`):** Uses `WebStandardStreamableHTTPServerTransport` so every request is stateless and compatible with serverless deployments.

## Data Model (`db/schema.sql`)

| Table | Purpose |
| --- | --- |
| `users` | Account credentials (`password_hash`), verification state (`email_verified`, `verification_token`, `verification_expires_at`), and user preferences (`city`, `diet`, `allergens`, `budget`). |
| `carts` | Active single-restaurant cart metadata per user. |
| `cart_items` | Line items (`dish_id`, `dish_name`, `price`, `quantity`) linked to `carts`. |
| `confirmations` | Short-lived (10-minute) checkout confirmations storing `cart_hash`, `total_amount`, and `requires_reconfirm`. |
| `orders` | Placed orders (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` or `CANCELLED`). |
| `order_items` | Snapshot of ordered dishes and prices linked to `orders`. |
| `rate_limits` | PostgreSQL-backed sliding/fixed window counters for auth, verification, demo, and eval endpoints. |

## Order Confirmation Flow

1. `preview_order` re-validates restaurant open status, dish availability, authoritative prices, and user guardrails, then stores a `Confirmation` bound to a SHA-256 hash of the cart.
2. `place_order` verifies the `confirmation_id` exists, has not expired, matches the current `cartHash`, and satisfies the `> Rs 2,000` explicit re-confirmation rule before atomically consuming the confirmation, inserting the order, and clearing the cart in a database transaction.

## Key Trade-offs

- **Stateless MCP per request:** Avoids in-memory session affinity requirements on serverless platforms at the cost of instantiating the lightweight MCP server/transport per call.
- **JSON catalog + PostgreSQL transactional state:** Keeps the 120-restaurant / 3,000-dish dataset fast and deterministic in memory while persisting users, carts, confirmations, orders, and rate limits in Supabase PostgreSQL.
- **Guided fallback mode:** Ensures the chat UI remains usable for testing when `GEMINI_API_KEY` is not configured.
