# DECISIONS.md

Architecture and tooling decisions for Twiggy Genie.

## 1. Single Next.js App for UI, API, and MCP
- **Decision**: Build the commerce backend, `/mcp` endpoint, and Genie chat UI in one Next.js (App Router) project.
- **Reason**: Keeps `/mcp` on the same domain as the web app, avoids extra deployment overhead, and lets the UI and MCP server import the same TypeScript modules directly.

## 2. Shared Core Library
- **Decision**: Put restaurant search, menu lookup, cart state, order flow, and guardrails in a shared core module used by both `/mcp` tools and the Genie chat API.
- **Reason**: Rules live in one place, so behavior stays identical whether called from chat or from an external MCP client.

## 3. Neon Postgres Database
- **Decision**: Use Neon Postgres for storing carts, orders, and user state.
- **Reason**: Vercel serverless functions are stateless; in-memory storage would lose carts and orders between requests. Neon has a free tier and works cleanly with serverless Postgres.

## 4. Gemini Free Tier
- **Decision**: Use the Gemini API free tier for chat, tool calling, and Hinglish/voice support.
- **Reason**: Project budget is zero cost.

## 5. Motion + Minimal Aceternity UI
- **Decision**: Use the `motion` package for UI animations, with a few free Aceternity UI components for visual polish where appropriate.
- **Reason**: Keeps the UI responsive and clean without pulling in heavy component frameworks.

## 6. Code-Enforced Guardrails
- **Decision**: Enforce allergen, diet, budget, and prompt-injection checks in deterministic server code rather than relying only on system prompts.
- **Reason**: Prompts can be bypassed or misread by an LLM; server-side checks guarantee safety rules are always applied.

## 7. Catalog Seed Strategy
- **Decision**: Load `data/restaurants.json` and `data/dishes.json` directly in `lib/data.ts` instead of seeding them into Postgres. Only `users`, `carts`, `cart_items`, `confirmations`, `orders`, and `order_items` live in Neon Postgres (`db/schema.sql`).
- **Reason**: The catalog is read-only and small (~100 restaurants, ~1,500 dishes). Reading from JSON keeps IDs (`R001`, `D0001`) untouched and avoids database sync scripts.

## 8. Light Shopping-App Theme
- **Decision**: Use a dense, light shopping-app theme everywhere: white page background, deep navy-teal top header (`#131921`) with white brand text, orange for main buttons/price highlights/star ratings, light grey section bands behind card rows, white cards with thin borders and small shadows, and green only for veg marks and success messages.
- **Reason**: Food and shopping apps read clearer in a bright, high-contrast layout, and reserving green for veg marks avoids visual confusion.

## 9. Stateless Streamable HTTP for `/mcp`
- **Decision**: Build `/mcp` (`app/mcp/route.ts`) using `WebStandardStreamableHTTPServerTransport` in stateless mode (`enableJsonResponse: true`, no `sessionIdGenerator`), creating a fresh `McpServer` per request bound to the authenticated user.
- **Reason**: Vercel serverless functions do not share memory across requests, so a session stored in one function instance would fail on the next request. Stateless mode authenticates every request via Bearer token, runs the shared core library against Postgres, and closes cleanly.

## 10. Eval Failure & Fix Log
- **Search mismatch on dish-level cuisines**: Queries like `"Bengaluru me veg biryani dhundho"` initially returned 0 restaurants because `searchRestaurants` only checked `restaurant.cuisine` and ignored dish names. Fixed `lib/search.ts` to match cuisine/query terms against both `restaurant.cuisine` and `dish.name` (respecting `vegOnly`).
- **Known dataset limit (#34)**: Intent `#34` (`Hyderabad`, `veg`, `no tree_nut`, `max_total <= 150`) fails because `data/dishes.json` has 0 veg, tree-nut-free dishes priced at or below Rs 150 in open Hyderabad restaurants. We report this honestly rather than relaxing the price cap.


