# Testing & Verification

## Unit Tests

```bash
npm test
```

Runs `node --test tests/*.test.ts` across 17 suites (42 tests) covering:
- Search ranking, filtering, and deduplication (`tests/search.test.ts`)
- Curated collection query generation (`tests/collections.test.ts`)
- Food image priority mapping (`tests/food-images.test.ts`)
- Dietary, allergen, budget, and prompt-injection guardrails (`tests/guardrails.test.ts`)
- Safe Markdown parsing (`tests/markdown.test.ts`)
- Cart quantity caps, order confirmation expiry/replay, and cancellation rules (`tests/orders.test.ts`)
- User isolation and email verification store flow (`tests/auth-orders.test.ts`)
- Rate limiting and verification token rotation (`tests/rate-limit.test.ts`)
- PostgreSQL TLS, atomic order placement, and safe redirect validation (`tests/security-remediation.test.ts`)

## Static & Build Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## MCP & Evaluation Scripts

Requires a running server (`npm run dev` or `npm start`) and `EVAL_SECRET` configured in `.env.local`:

```bash
node scripts/test-mcp.ts
node scripts/evals.ts
```

- `scripts/test-mcp.ts` validates unauthenticated 401 rejection, all 8 MCP tools, allergen blocking, confirmation replay prevention, order cancellation, and synthetic test-user cleanup.
- `scripts/evals.ts` runs the intent evaluation suite and writes updated results to `evals/results.md` and `evals/results.json`.
