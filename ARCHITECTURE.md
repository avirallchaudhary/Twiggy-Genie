# Architecture

## System Overview

Twiggy Genie separates transport layers (Next.js storefront, Genie SSE chat API, and stateless `/mcp`) from business logic by routing every operation through a shared TypeScript core library in `lib/`.

```mermaid
flowchart LR
  User["User (Browser)"] --> Frontend["Next.js App Router UI (/search, /genie, /cart, /orders)"]
  Frontend -->|POST /api/chat SSE| Agent["lib/agent.ts (8-round loop)"]
  Frontend -->|REST APIs| Core["Shared Core (search, guardrails, cart, orders)"]
  Agent -->|Gemini API| Gemini["Google Gemini"]
  Agent --> Tools["lib/tools.ts"]
  Tools --> Core

  MCPClient["External MCP Client"] -->|POST /mcp + Bearer| MCPRoute["app/mcp/route.ts"]
  MCPRoute --> MCPServer["lib/mcp-server.ts (8 tools)"]
  MCPServer --> Core

  Core --> Data["data/*.json (Catalog: 120 restaurants, 3,000 dishes)"]
  Core --> Store["lib/store.ts"]
  Store -->|DATABASE_URL set| PG["Supabase PostgreSQL (pg + TLS)"]
  Store -->|Dev fallback| Mem["In-Memory Store"]
```

## Data Model (`db/schema.sql`)

- **Static catalog (`data/restaurants.json`, `data/dishes.json`)**: Loaded by `lib/data.ts` with canonical IDs (`R001`, `D0001`).
- **Transactional tables (`db/schema.sql`)**:
  - `users`: `id`, `email`, `password_hash`, `name`, `address`, `city`, `diet`, `allergens[]`, `budget`, `email_verified`, `verification_token`, `verification_expires_at`, `created_at`
  - `revoked_sessions`: `jti` (PK), `user_id`, `expires_at`, `revoked_at`
  - `carts`: `user_id` (PK), `restaurant_id`, `restaurant_name`, `updated_at`
  - `cart_items`: `(user_id, dish_id)` (PK), `dish_name`, `price`, `quantity`
  - `confirmations`: `id`, `user_id`, `restaurant_id`, `cart_hash`, `total_amount`, `requires_reconfirm`, `expires_at`, `created_at`
  - `orders`: `id`, `user_id`, `restaurant_id`, `restaurant_name`, `total_amount`, `status`, `placed_at`, `cancelled_at`
  - `order_items`: `(order_id, dish_id)` (PK), `dish_name`, `price`, `quantity`
  - `rate_limits`: `key` (PK), `count`, `reset_at`, `updated_at`
  - `chat_conversations`: `id` (PK), `user_id`, `title`, `created_at`, `updated_at`
  - `chat_messages`: `id` (PK), `conversation_id`, `user_id`, `role`, `content`, `traces_json`, `cards_json`, `created_at`
  - `group_orders`, `group_participants`, `group_items`: shared-link group ordering with per-participant diet/allergen checks

## Security Boundaries & Order Request Flow

1. **Auth & Session Revocation**: `getAuthenticatedUser(request)` verifies the HMAC-SHA256 Bearer token or `twiggy_session` cookie, checks `revoked_sessions` (failing closed on DB errors), and loads the user from `lib/store.ts`.
2. **Rate Limiting**: `consumeRateLimit` (`lib/rate-limit.ts`) atomically enforces PostgreSQL-backed quotas across auth, demo, eval token, group orders, and chat (`lib/chat-rate-limit.ts`: `20` requests / `5m` per user).
3. **Add to cart**: `addToCart` checks open status, runs `checkDishAllowed` (normalized allergens + diet), enforces quantity bounds (`1–50`) and single-restaurant cart rules, and persists to `carts`/`cart_items`.
4. **Preview**: `previewOrder` re-checks guardrails and authoritative dish prices, computes a SHA-256 `cartHash`, checks if `subtotal > 2000` (`requiresReconfirm`), and saves a 10-minute `Confirmation`.
5. **Place order**: `placeOrder` verifies `confirmationId` exists for `user.id`, is unexpired, matches `hashCart(cart)`, and satisfies `reconfirmOverLimit = true` above Rs 2,000, then atomically consumes the confirmation, writes `orders`/`order_items`, and clears the cart in one transaction.
6. **Track / Cancel**: `trackOrder` computes simulated status from elapsed minutes (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`). `cancelOrder` succeeds only in `PLACED` or `ACCEPTED`.

## Frontend & Responsive Architecture

- **Desktop (`>= 1024px` / `xl`):** Editorial dark-espresso hero with interactive plate carousel (`components/HomeHero.tsx`), 3-column Genie workspace (`Conversations` sidebar, streaming chat, and `Your Cart` drawer in `components/GenieWorkspace.tsx`), and full commerce routes (`/search`, `/restaurants/[id]`, `/cart`, `/checkout`, `/orders`, `/account`, `/connect-ai`, `/evaluations`).
- **Mobile (`< 1024px`):** Reversible scroll-driven folded hero transition on `/` (`HomeClient.tsx` + `HomeHero.tsx` using `requestAnimationFrame`-throttled `IntersectionObserver` + scroll position with hysteresis and `prefers-reduced-motion` support), bottom navigation (`MobileBottomNav.tsx`), and mobile-only `+ New chat` and `Chats (N)` thread-switcher controls in `GenieWorkspace.tsx`.

## Key Trade-offs

- **Stateless `/mcp` for serverless**: `app/mcp/route.ts` creates a fresh `McpServer` and `WebStandardStreamableHTTPServerTransport` per request so Vercel serverless invocations do not depend on in-memory session affinity.
- **Confirmation ID in code**: Binding `placeOrder` to a server-issued `confirmationId` and cart hash prevents an LLM or client from placing an order without a preview or after cart edits.
- **Catalog in JSON + PostgreSQL state**: Keeps the 120-restaurant / 3,000-dish catalog fast and deterministic while persisting users, carts, confirmations, orders, sessions, and rate limits in Supabase PostgreSQL.
- **Guided fallback mode**: When `GEMINI_API_KEY` is missing or unavailable, `lib/agent.ts` falls back to rule-based English/Hinglish intent handling using the same core tools.
