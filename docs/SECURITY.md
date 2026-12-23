# Security Controls

## Authentication & Session Integrity
- **Password Hashing:** `bcryptjs` with cost factor 10 (`lib/auth.ts`).
- **Session Tokens:** HMAC-SHA256 signed payloads verified with `crypto.timingSafeEqual`; `AUTH_SECRET` fails closed in production if missing.
- **Cookies:** `twiggy_session` is set `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production.
- **Email Verification:** Unverified users cannot log in (HTTP 403). Verification tokens are single-use and rotated on resend.

## Rate Limiting & Endpoint Protection
- **Shared PostgreSQL Rate Limiter (`lib/rate-limit.ts`):** Protects signup, login, email verification, resend verification, demo auth, and eval token issuance.
- **Eval Endpoint (`app/api/eval/token/route.ts`):** Requires `EVAL_SECRET` via `x-eval-secret` using constant-time comparison and fails closed in production.
- **Demo Endpoint (`app/api/auth/demo/route.ts`):** Gated by `ENABLE_DEMO_AUTH` in production and rate-limited per IP.

## Database & Transport Security
- **Parameterized SQL:** All `pg` queries in `lib/store.ts` and `lib/rate-limit.ts` use `$1, $2, ...` placeholders.
- **TLS Verification:** Remote PostgreSQL connections enforce `rejectUnauthorized: true` and support `PG_CA_CERT` (`lib/store.ts`).
- **User Isolation:** All cart, order, profile, chat, and MCP operations scope reads and writes to `user.id` from the verified session/token.

## Browser & Application Hardening
- **Security Headers (`next.config.ts`):** Sets `Content-Security-Policy` (no `'unsafe-eval'` in production), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Strict-Transport-Security`.
- **Open Redirect Protection (`lib/url.ts`):** Validates `next` login redirect targets to allow only relative single-slash internal paths.
- **XSS & Prompt Injection:** Assistant chat messages render through a pure React JSX Markdown parser (`lib/markdown.ts`, `components/MarkdownText.tsx`) without `dangerouslySetInnerHTML`. Restaurant descriptions are stripped of instruction-like patterns in `lib/guardrails.ts`.
