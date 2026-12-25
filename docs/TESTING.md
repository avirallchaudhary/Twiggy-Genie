# Testing & Verification

## Unit Tests

```bash
npm test
```

Runs `node --test tests/*.test.ts` across **35 suites (103 tests)** covering:
- Search ranking, filtering, deduplication, and 300ms debounce/timeout/retry (`tests/search.test.ts`, `tests/search-debounce-retry.test.ts`)
- Curated collection query generation (`tests/collections.test.ts`)
- Food image priority mapping (`tests/food-images.test.ts`)
- Dietary, allergen, budget, and prompt-injection guardrails (`tests/guardrails.test.ts`, `tests/allergy-guardrail.test.ts`)
- Safe Markdown parsing (`tests/markdown.test.ts`)
- Cart quantity caps, order confirmation expiry/replay, and cancellation rules (`tests/orders.test.ts`, `tests/checkout-validation.test.ts`)
- User isolation, session revocation, and email verification (`tests/auth-orders.test.ts`, `tests/session-revocation.test.ts`)
- Rate limiting, chat per-user rate limiting, and demo/session route contracts (`tests/rate-limit.test.ts`, `tests/chat-rate-limit.test.ts`, `tests/demo-auth.test.ts`, `tests/session-route.test.ts`)
- PostgreSQL TLS, atomic order placement, and safe redirect validation (`tests/security-remediation.test.ts`)

## Static & Build Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## MCP & Evaluation Scripts

Requires a running server (`npm run dev` or `npm start`):

```bash
node scripts/test-mcp.ts
node scripts/evals.ts
```

- `scripts/test-mcp.ts` validates unauthenticated `401` rejection, public `POST /api/eval/token`, all 8 MCP tools, allergen blocking, confirmation replay prevention, order cancellation, and synthetic test-user cleanup.
- `scripts/evals.ts` runs the 55-intent evaluation suite (`40` core + `15` extended edge cases) and writes updated results to `evals/results.md` and `evals/results.json`.
