# Testing & Verification

## Unit Tests

```bash
npm test
```

Runs `node --test tests/*.test.ts` across **35 suites (113 tests)** covering:
- Search ranking, filtering, deduplication, and 300ms debounce/timeout/retry (`tests/search.test.ts`, `tests/search-debounce-retry.test.ts`)
- Curated collection query generation (`tests/collections.test.ts`)
- Food image priority mapping (`tests/food-images.test.ts`)
- Dietary, allergen, budget, and prompt-injection guardrails (`tests/guardrails.test.ts`, `tests/allergy-guardrail.test.ts`, `tests/p0-p1-fixes.test.ts`)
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

## Browser QA Coverage
- Verified desktop (`1440×900`) and mobile (`360×800`, `390×844`, `430×932`) layouts in Playwright against `next start`.
- Verified reversible mobile Home Hero fold/restore across repeated scroll cycles and page reloads, mobile Genie `+ New chat` + `Chats (N)` thread switching, `/connect-ai` production URLs and copy buttons, and `/evaluations`.

## Known Unverified Behaviors
- **Physical microphone hardware:** Voice input silence auto-send is verified via unit tests and simulated browser checks; live microphone capture requires manual testing with hardware permissions.
- **Hidden 15-task contest suite:** External evaluator suite; not executed locally.
- **360px Genie composer edge:** At `360px` width, the bottom composer `Send` button clips slightly on the right edge (`Chats` / `+ New chat` header buttons fit cleanly).
