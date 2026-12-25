# Changelog

## Unreleased — Final Release Preparation (`main`)

### Home
- Replaced the one-way mobile hero fold gate (`hasFoldedRef`) with a reversible, `requestAnimationFrame`-throttled `IntersectionObserver` and scroll-position transition tied to the mobile `ASK GENIE` card (`HomeClient.tsx`, `HomeHero.tsx`), respecting `prefers-reduced-motion` while leaving desktop (`>= 1024px`) unchanged.
- Preserved city-aware hero dish selection and dish-matched food photography (`lib/hero-dishes.ts`, `lib/food-images.ts`).

### Genie
- Added a mobile-only (`xl:hidden`) `+ New chat` (`aria-label="New conversation"`) button and collapsible `Chats (N)` thread switcher in `GenieWorkspace.tsx`.
- Hardened `startNewThread` to abort in-flight streams, clear draft composer input and pending diet-switch prompts, preserve prior conversations, and prevent duplicate empty threads on repeated taps.
- Maintained per-turn budget isolation, contextual follow-up handling, and current-message language switching.

### Safety & Guardrails
- Added regression coverage in `tests/p0-p1-fixes.test.ts` confirming that peanut-allergy users cannot add peanut-containing dishes via `executeCoreTool`, existing cart contents remain untouched, and stored user allergens remain unchanged.
- Confirmed all peanut-allergy evaluations (`#1`, `#6`, `#E1`), `scripts/test-mcp.ts`, and `tests/allergy-guardrail.test.ts` pass 100%.

### Cart & Checkout
- Preserved deterministic server-side diet, allergen, budget, single-restaurant, closed-restaurant, and `> ₹2,000` re-confirmation guardrails across REST APIs and all 8 MCP tools.

### Connect AI & Evaluations
- Replaced all `<your-domain>` placeholders in `components/ConnectAiClient.tsx` and `README.md` with the live Production URL (`https://twiggy-genie-pink-three.vercel.app/`).
- Updated evaluation documentation (`docs/EVALUATION.md`, `evals/results.md`, `evals/results.json`) to reflect the latest `54/55 (98.2%)` run and the honest dataset limitation on Intent `#34` (`0` vegetarian tree-nut-free dishes `<= ₹150` in open Hyderabad restaurants).

### Mobile UX
- Verified reversible Home Hero fold/restore across `360px`, `390px`, and `430px` viewports and mobile Genie conversation switching at `390px` and `360px` with desktop (`1440×900`) pixel-for-pixel unchanged.
