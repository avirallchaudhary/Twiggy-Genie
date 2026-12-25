# Judge Guide & 20-Minute Contest Walkthrough

## Accessing the Application
- **Production URL:** `https://twiggy-genie-pink-three.vercel.app/`
- **Account / Sign In:** `/account`
- **Genie AI Workspace:** `/genie`
- **MCP Connection Guide:** `/connect-ai`
- **Evaluation Dashboard:** `/evaluations`

### Judge Demo Configuration
- When `ENABLE_DEMO_AUTH=true` is set in the environment, **Try Judge Demo** appears on `/account` and `/genie`, creating an isolated `demo_<uuid>@demo.local` user with its own cart, orders, and default Bengaluru vegetarian preferences (`₹500` budget).
- When `ENABLE_DEMO_AUTH` is unset or `false` in production, the UI hides **Try Judge Demo** and directs users to **Sign in or Create Account**.
- Normal email/password registration with Resend email verification remains active regardless of `ENABLE_DEMO_AUTH`.

---

## 20-Minute Walkthrough Script

### 1. Problem & Architecture (2 min)
- Open `/` and introduce Twiggy Genie: conversational AI ordering + deterministic storefront backed by 120 restaurants and 3,000 dishes across 6 cities.
- Highlight that all diet, allergen, budget, and confirmation rules are enforced in TypeScript on the server (`lib/guardrails.ts`, `lib/orders.ts`), not solely by LLM prompts.

### 2. Restaurant Discovery & Debounced Search (3 min)
- Switch city in the header (`Bengaluru` / `Mumbai`).
- Open `/search`, type `"dosa"` without pressing Enter — show 300ms debounced search updating results automatically, plus Cuisine, Veg/Jain, Budget slider, and Allergen exclusion filters.
- Show empty-state recovery (`Reset filters`) when filters yield zero matches.

### 3. Diet, Allergen & Budget Guardrails (4 min)
- On `/account`, set Diet to `veg`, add `peanut` allergen, and set Budget to `₹500`.
- Visit a restaurant menu (`/restaurants/[id]`) or search: peanut-containing dishes are blocked/marked unavailable and cannot be added to cart.
- Add dishes exceeding `₹500` to show the live budget warning and checkout validation block.

### 4. Genie AI Ordering & Retry/Rate-Limit Resilience (4 min)
- Open `/genie`, ask in English or Hinglish (e.g., `"Bengaluru mein veg masala dosa dikhao under 300"`).
- Show streaming response, tool-call trace badges, restaurant/dish cards, and live cart synchronization.
- Note 30-second request timeout, inline **Retry** button on failed turns, and per-user rate limiting (`20` requests / `5m`).

### 5. Cart, Confirmation & Order Lifecycle (3 min)
- Open `/cart` and `/checkout` to show the 4-point validation checklist (diet, allergens, budget, address).
- Preview order (`10`-minute SHA-256 `confirmationId`; explicit re-confirmation required above `₹2,000`), place simulated order, and track status progression (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) or cancel on `/orders`.

### 6. Remote MCP Integration & Evaluations (4 min)
- Open `/connect-ai` to show the stateless Streamable HTTP endpoint (`POST /mcp`) and all 8 user-scoped tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
- Demonstrate `POST /api/eval/token` issuing a Bearer token for a given `{ diet, allergens, city, budget }` profile.
- Open `/evaluations` and `docs/EVALUATION.md` to review measured evaluation results.

---

## Known Limitations
- The seeded Bengaluru dataset currently contains **zero** Biryani, Healthy, and Seafood listings; searches for those categories in Bengaluru honestly return empty results with recovery actions rather than fabricated dishes.
- Orders are simulated (`Simulated orders · No payments`); no real payment gateway is connected.
- Live Gemini responses depend on `GEMINI_API_KEY` quota/availability; otherwise `lib/agent.ts` falls back to local guided mode.
