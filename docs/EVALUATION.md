# Evaluation Report

## Fresh Evaluation Run (`2026-12-25`)
- **Runner:** `node scripts/evals.ts` against local production server (`next start`) backed by Supabase PostgreSQL
- **Machine-Readable Output:** `evals/results.json`
- **Human-Readable Table:** `evals/results.md`

### Summary
- **Overall 55-Intent Suite:** **54 / 55 passed (98.2%)**
- **Core 40-Intent Suite (`#1–#40`):** **39 / 40 passed (97.5%)**
- **Extended Edge-Case Suite (`#E1–#E15`):** **15 / 15 passed (100.0%)**
- **MCP Integration Suite (`node scripts/test-mcp.ts`):** **14 / 14 checks passed (100.0%)**

---

## Measured End-to-End Metrics (25+ Metrics)

| # | Metric | Measured Value | Source |
| --- | --- | --- | --- |
| 1 | Overall 55-intent pass rate | 98.2% (54/55) | `evals/results.json` |
| 2 | Core 40-intent pass rate | 97.5% (39/40) | `evals/results.json` |
| 3 | Extended E1–E15 pass rate | 100.0% (15/15) | `evals/results.json` |
| 4 | MCP-mode intent pass rate | 97.9% (47/48) | `evals/results.json` |
| 5 | Chat clarifying-question pass rate | 100.0% (7/7) | `evals/results.json` |
| 6 | Total tool calls executed | 313 | `evals/results.json` |
| 7 | Average tool calls per intent | 5.7 | `evals/results.md` |
| 8 | Mean end-to-end latency | 8,230 ms | `evals/results.md` |
| 9 | Median (p50) latency | 8,720 ms | `evals/results.json` |
| 10 | p95 latency | 10,910 ms | `evals/results.json` |
| 11 | Minimum intent latency | 2,416 ms | `evals/results.json` |
| 12 | Maximum intent latency | 11,039 ms | `evals/results.json` |
| 13 | Constraint violations (`evals.ts`) | 1 (#34 no dish in dataset) | `evals/results.json` |
| 14 | Peanut & allergen trap blocking (`#1`, `#6`, `E1–E3`) | 100% passed | `evals/results.json` |
| 15 | Jain & Eggetarian diet enforcement (`E4–E5`) | 2/2 passed (100%) | `evals/results.json` |
| 16 | Closed restaurant blocking (`E10`) | 1/1 passed (100%) | `evals/results.json` |
| 17 | MCP tool count (`listTools`) | Exact 8 tools | `scripts/test-mcp.ts` |
| 18 | Unauthenticated `/mcp` rejection | HTTP 401 (100%) | `scripts/test-mcp.ts` |
| 19 | Public `POST /api/eval/token` contract | 200 + valid token | `scripts/test-mcp.ts` |
| 20 | Peanut dish blocking in `get_menu` & `add_to_cart` | Blocked with reason | `scripts/test-mcp.ts` |
| 21 | Wrong `confirmation_id` rejection | Blocked cleanly | `scripts/test-mcp.ts` |
| 22 | Valid `confirmation_id` order placement | `PLACED` + cart cleared | `scripts/test-mcp.ts` |
| 23 | Order tracking & `PLACED` cancellation | Verified (`CANCELLED`) | `scripts/test-mcp.ts` |
| 24 | Synthetic eval user cleanup | Deleted (`1` user) | `scripts/test-mcp.ts` |
| 25 | Unit test pass rate | 113/113 (35 suites, 100%) | `npm test` |
| 26 | Chat rate-limit enforcement | 20/5m per user (`429`) | `tests/chat-rate-limit.test.ts` |

---

## Failure Analysis (`#34`)
- **Intent `#34`:** `"a dessert under 150"` (`budget: 150`, `diet: "veg"`, `allergens: ["tree_nut"]`, `city: "Hyderabad"`).
- **Result:** `FAIL` (`No safe dish found within constraints in Hyderabad.`).
- **Root Cause:** The official seeded dataset (`data/dishes.json`) contains **0** vegetarian, tree-nut-free dishes priced at or below `₹150` in open `Hyderabad` restaurants. The system refuses honestly rather than fabricating dishes or violating the `₹150` budget guardrail.
- **Peanut Safety Evaluations:** All peanut-specific evaluations (`#1`, `#6`, `#E1`), `scripts/test-mcp.ts`, and `tests/allergy-guardrail.test.ts` / `tests/p0-p1-fixes.test.ts` pass 100%.

## Historical vs. Current Scope & Unverified Items
- **Current Run (`2026-12-25`):** **54/55 (98.2%)** in `evals/results.json` (`8,230 ms` mean latency, `5.7` avg tool calls).
- **Historical Benchmark Runs (`lib/eval-summary.ts`):** Earlier 40-intent sample (`39/40`, `97.5%`), initial live Gemini `gemini-2.5-flash` run (`9/10`, `90%`, `20,568 ms` mean latency), and prior 55-intent baseline (`52/55`, `94.5%`).
- **Hidden 15-task contest evaluation:** **UNVERIFIED** (external/private contest evaluator suite; not executed locally).
- **Live Gemini vs. guided mode:** In `scripts/evals.ts`, clarifying-question cases (`chat-demo` mode) ran against the local chat endpoint; live Gemini API behavior depends on `GEMINI_API_KEY` quota/availability.
