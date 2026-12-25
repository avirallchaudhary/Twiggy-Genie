# Security Controls

## Authentication & Session Integrity
- **Password Hashing:** `bcryptjs` with cost factor 10 (`lib/auth.ts`).
- **Session Tokens:** HMAC-SHA256 signed payloads verified with `crypto.timingSafeEqual`; `AUTH_SECRET` fails closed in production if missing (`lib/auth.ts`).
- **Cookies:** `twiggy_session` is set `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production.
- **Session Revocation:** Logout revokes the session token ID (`jti`) in `revoked_sessions` (`lib/store.ts`). Protected APIs and `/mcp` reject revoked tokens and fail closed on database errors.
- **Email Verification:** Unverified users cannot log in (HTTP `403`). Verification tokens are single-use, expire after 24 hours, and rotate on resend.

## Judge Demo & Evaluation Endpoints
- **Judge Demo (`POST /api/auth/demo`, `lib/demo-auth.ts`):**
  - Disabled by default in production unless `ENABLE_DEMO_AUTH="true"`.
  - `GET /api/session` exposes `demoEnabled` so the UI hides the **Try Judge Demo** button cleanly when disabled.
  - Creates isolated `demo_<uuid>@demo.local` users with separate carts, orders, and preferences, and is rate-limited per IP (`10` attempts / `15m`).
- **Evaluation Token (`POST /api/eval/token`, `lib/eval-token.ts`):**
  - Implements the public competition evaluation contract (`diet`, `allergens`, `city`, `budget`) returning `{ token }` for fresh isolated eval users, rate-limited per IP (`20` attempts / `15m`).

## Rate Limiting (`lib/rate-limit.ts`)
PostgreSQL-backed atomic rate limiting via `rate_limits`:
- **Chat (`app/api/chat/route.ts`, `lib/chat-rate-limit.ts`):** `20` requests / `5m` per authenticated `user.id` (`chat:user:<id>`), checked once per request before SSE streaming starts; returns `429` with `Retry-After` or sanitized `503` on DB error.
- **Auth & Verification:** Login (`5` failed attempts / `15m` per IP+email), Signup (`10` / `15m` per IP), Verify (`15` / `15m` per IP), Resend verification (per-IP and per-account limits).
- **Demo / Eval / Group Orders:** Protected with `consumeRateLimit()` and `Retry-After` headers.

## Database & Transport Security
- **Parameterized SQL:** All `pg` queries in `lib/store.ts` and `lib/rate-limit.ts` use `$1, $2, ...` placeholders.
- **TLS Verification:** Remote PostgreSQL connections enforce `rejectUnauthorized: true` and support `PG_CA_CERT` (`lib/store.ts`).
- **User Isolation:** All cart, order, profile, chat, and MCP operations scope reads and writes to `user.id` from the verified session/token.

## Browser & Application Hardening
- **Security Headers (`next.config.ts`):** Sets `Content-Security-Policy` (no `'unsafe-eval'` in production), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Strict-Transport-Security`.
- **Open Redirect Protection (`lib/url.ts`):** Validates `next` login redirect targets to allow only relative single-slash internal paths.
- **XSS & Prompt Injection:** Assistant chat messages render through a pure React JSX Markdown parser (`lib/markdown.ts`, `components/MarkdownText.tsx`) without `dangerouslySetInnerHTML`. Restaurant descriptions are stripped of instruction-like patterns in `lib/guardrails.ts`.

## Cart, Budget & Checkout Protection
- **Deterministic Diet & Allergen Guardrails (`lib/guardrails.ts`):** Every dish addition (`add_to_cart`, `/api/cart`), menu listing (`get_menu`), and checkout preview re-validates the user's normalized diet (`veg`, `jain`, `eggetarian`, `nonveg`) and allergens (with singular/plural normalization such as `peanut` / `peanuts`). Incompatible dishes are rejected and never mutate the cart or user profile.
- **Budget & High-Value Order Confirmation (`lib/orders.ts`):** Cart and checkout compute authoritative subtotals from catalog prices, surface exact over-budget amounts against `user.budget`, and require `reconfirmOverLimit: true` when `subtotal > 2000` (`₹2,000`).
- **Atomic Confirmation Consumption:** `placeOrder` validates a server-issued 10-minute `confirmationId` bound to a SHA-256 `cartHash` and consumes it atomically with order creation.

## Known Limitations
- Production Judge Demo (`ENABLE_DEMO_AUTH`) requires explicit opt-in via Vercel Production environment variables; when disabled, judges must sign up or use an authenticated session/eval token.
- `rate_limits` rows expire by window reset timestamp; periodic cleanup is not automated via a cron job.
