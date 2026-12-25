# AI Usage Log

This log documents the AI tools used in Twiggy Genie, their runtime and development roles, human review responsibilities, verification methods, and corrections made during development.

## AI Tools Used
- **Google Gemini API (`gemini-3.5-flash-lite`):** Runtime conversational AI model used via `generativelanguage.googleapis.com` SSE streaming in `lib/agent.ts`.
- **Antigravity:** AI coding and debugging assistant used during local development, security auditing, regression test authoring, and browser QA verification.

## Gemini's Role in the Application
- **Natural-Language Understanding & Synthesis:** Interprets English and Hinglish ordering requests, resolves dietary/budget/city context, and synthesizes concise user-facing responses.
- **Multi-Round Tool Calling:** Executes up to 8 tool rounds per turn across the 8 core commerce tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order` in `lib/tools.ts`).
- **Guided Fallback:** When `GEMINI_API_KEY` is absent, rate-limited, or times out, `lib/agent.ts` falls back to a deterministic local guided mode backed by the same core tools.

## Antigravity's Role in Coding Assistance & Debugging
- **AI-Assisted Implementation Areas:**
  - Next.js App Router pages, API route handlers, and React UI components (`app/`, `components/`).
  - PostgreSQL persistence (`lib/store.ts`), HMAC session revocation (`revoked_sessions`), and rate limiting (`lib/rate-limit.ts`).
  - Remote Streamable HTTP MCP server (`lib/mcp-server.ts`) and SSE chat streaming (`app/api/chat/route.ts`).
  - Automated test suites (`tests/*.test.ts`), MCP integration tests (`scripts/test-mcp.ts`), evaluation harness (`scripts/evals.ts`), and project documentation (`README.md`, `ARCHITECTURE.md`, `docs/`).
- **Debugging & Hardening Support:** Assisted in diagnosing and resolving production readiness, security, state synchronization, mobile UX, and P0 card/Jain defects.

## Human Review & Testing Responsibilities
- The repository owner (Avik) defined feature and release scope, reviewed code diffs and live desktop/mobile UI behavior, verified dataset constraints and competition requirements, and explicitly approved each release commit and production push.

## How Generated Code & AI Recommendations Were Verified
- **Deterministic Server Guardrails:** Dietary (`veg`, `jain`, `eggetarian`, `nonveg`), allergen (peanut, tree nut, dairy, gluten, soy, egg, shellfish), non-veg/chicken exclusion, budget limits, closed-restaurant checks, prompt-injection stripping (`lib/guardrails.ts`), and SHA-256 order confirmations (`lib/orders.ts`) are enforced in TypeScript code rather than trusting LLM prompts.
- **Canonical Card Reconciliation:** `reconcileTurnCards` (`lib/card-sync.ts`) reconciles Genie's final response text against canonical tool results from the same turn so rendered dish cards and prices cannot diverge from tool outputs.
- **Automated Checks:** Verified with `npm test` (`115/115` unit tests across `35` suites), `npm run lint`, `npx tsc --noEmit`, `npm run build`, `node scripts/test-mcp.ts` (`14/14` MCP checks), `node scripts/evals.ts` (`54/55` intents, `98.2%`), and Playwright browser verification locally and on Vercel Production.

## Known Limitations & Corrections Made During Development
- **Genie Text vs. Card Synchronization (`lib/card-sync.ts`, `lib/agent.ts`, `components/GenieWorkspace.tsx`):** Fixed intermediate `get_menu` SSE events overwriting final recommendation cards and fixed `"Under your budget"` falling back to saved profile budget instead of active turn budget.
- **Jain Metadata Filtering (`lib/search.ts`, `lib/tools.ts`, `lib/mcp-server.ts`, `lib/prompt.ts`):** Fixed false negatives where `query="jain"` searched dish names instead of `jain_friendly && veg_type === "veg"` dataset metadata.
- **Mobile Hero & Genie UX (`components/HomeClient.tsx`, `components/GenieWorkspace.tsx`):** Replaced one-way `hasFoldedRef` scroll folding with a reversible `IntersectionObserver` + scroll-position transition and added mobile-only `+ New chat` and `Chats (N)` controls.
- **Connect AI URLs (`components/ConnectAiClient.tsx`, `README.md`):** Replaced `<your-domain>` placeholders with the live production URL `https://twiggy-genie-pink-three.vercel.app/`.
- **Dataset & Evaluation Constraints:** Intent `#34` (`54/55`) remains an honest failure because `data/dishes.json` has `0` vegetarian, tree-nut-free desserts `<= ₹150` in open Hyderabad restaurants. Physical microphone capture and the external 15-task hidden contest evaluator remain unverified locally.
