# AI Usage Log

This log documents the AI tools used during the development of Twiggy Genie, their roles, and the human engineering verification applied.

## Runtime AI Integration
- **Model:** Google Gemini (`gemini-3.5-flash-lite` via `generativelanguage.googleapis.com` SSE streaming in `lib/agent.ts`).
- **Role:** Natural-language English/Hinglish intent understanding, multi-round tool selection (up to 8 rounds), and response synthesis across the 8 commerce tools (`lib/tools.ts`).
- **Fallback:** Deterministic local guided assistant mode in `lib/agent.ts` when `GEMINI_API_KEY` is absent or rate-limited.

## Development Assistance
- **Coding Assistants:** Used for iterative TypeScript implementation, UI component refinement, test generation, security auditing, and documentation structuring.
- **Human & Automated Verification:**
  - All dietary (`veg`, `jain`, `eggetarian`, `nonveg`), allergen, budget, closed-restaurant, and order-confirmation guardrails were verified in TypeScript unit tests (`node --test tests/*.test.ts`), not trusted solely to LLM prompts.
  - All MCP endpoints (`scripts/test-mcp.ts`), evaluation suites (`scripts/evals.ts`), ESLint, `tsc --noEmit`, `next build`, and desktop/mobile browser QA checks were executed and inspected directly before release.
