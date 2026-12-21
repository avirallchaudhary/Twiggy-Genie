# Architecture

## System Overview

```mermaid
flowchart LR
  UI["Genie Chat UI (/)"] -->|POST /api/chat SSE| Agent["lib/agent.ts (8-round loop)"]
  Agent -->|Gemini API| Gemini["Gemini Free Tier"]
  Agent --> Tools["lib/tools.ts"]
  MCPClient["External MCP Client"] -->|POST /mcp + Bearer| MCPRoute["app/mcp/route.ts"]
  MCPRoute --> MCPServer["lib/mcp-server.ts (8 tools)"]
  MCPServer --> Core["Shared Core (search, guardrails, cart, orders)"]
  Tools --> Core
  Core --> Data["data/*.json (Catalog)"]
  Core --> Store["lib/store.ts"]
  Store -->|DATABASE_URL set| Neon["Neon Postgres"]
  Store -->|Unset| Mem["In-Memory Fallback"]
```

## Data Model

- **Static catalog (`data/restaurants.json`, `data/dishes.json`)**: Loaded once by `lib/data.ts`. Keeps original IDs (`R001`, `D0001`).
- **Transactional tables (`db/schema.sql`)**:
  - `users`: `id`, `email`, `password_hash`, `name`, `address`, `city`, `diet`, `allergens[]`, `budget`, `created_at`
  - `carts`: `user_id` (PK), `restaurant_id`, `restaurant_name`, `updated_at`
  - `cart_items`: `(user_id, dish_id)` (PK), `dish_name`, `price`, `quantity`
  - `confirmations`: `id`, `user_id`, `restaurant_id`, `cart_hash`, `total_amount`, `requires_reconfirm`, `expires_at`, `created_at`
  - `orders`: `id`, `user_id`, `restaurant_id`, `restaurant_name`, `total_amount`, `status`, `placed_at`, `cancelled_at`
  - `order_items`: `(order_id, dish_id)` (PK), `dish_name`, `price`, `quantity`

## Order Request Flow

1. **Auth**: `getAuthenticatedUser(request)` verifies the HMAC-SHA256 Bearer token or `twiggy_session` cookie and loads the user from `lib/store.ts`.
2. **Add to cart**: `addToCart` checks if the restaurant is open, runs `checkDishAllowed` (allergens + diet), enforces one restaurant per cart, and updates `carts`/`cart_items`.
3. **Preview**: `previewOrder` re-checks guardrails on every cart item, computes a SHA-256 `cartHash`, checks if `subtotal > 2000` (`requiresReconfirm`), and saves a 10-minute `Confirmation`.
4. **Place order**: `placeOrder` verifies `confirmationId` exists for `user.id`, is unexpired, still matches `hashCart(cart)`, and has `reconfirmOverLimit = true` if above Rs 2,000. It then writes `orders`/`order_items`, deletes the confirmation, and clears the cart.
5. **Track / Cancel**: `trackOrder` computes status from elapsed minutes since `placedAt` (`PLACED` -> `ACCEPTED` -> `PREPARING` -> `OUT_FOR_DELIVERY` -> `DELIVERED`). `cancelOrder` only succeeds in `PLACED` or `ACCEPTED`.

## Trade-offs

- **Stateless `/mcp` for serverless**: `app/mcp/route.ts` creates a new `McpServer` and `WebStandardStreamableHTTPServerTransport` per request with no in-memory session map, so Vercel serverless functions never lose session state across invocations.
- **Confirmation ID in code**: Binding `placeOrder` to a server-issued `confirmationId` and cart hash prevents an LLM from placing an order without a preview or after cart edits.
- **Catalog in JSON vs. Postgres**: Keeping the read-only catalog in `data/*.json` avoids database seed/sync scripts while keeping transactional user/cart/order state in Neon Postgres.
- **Demo mode fallback**: When `GEMINI_API_KEY` is missing, `lib/agent.ts` falls back to rule-based English/Hinglish intent handling so the app stays testable at zero cost.
