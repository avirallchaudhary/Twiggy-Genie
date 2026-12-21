# AGENTS.md

Coding rules and conventions for Twiggy Genie.

## Code Structure
- Keep files small with one clear responsibility per file.
- Use clear, specific names for files, functions, and variables.
- Write strict TypeScript everywhere. Do not use `any` unless there is a comment explaining why it is required.
- Remove dead code, unused imports, commented-out code, and stray `console.log` calls before finishing any change.
- Comments should explain why something is done, not what the code already says.

## Writing Style
- Keep UI text, docs, comments, and commit messages short, plain, and specific.
- Avoid marketing fluff and filler phrases. Say what the code or feature does directly.

## Validation, Auth, and Secrets
- Validate inputs on every API route and MCP tool before running business logic.
- Enforce auth and resource ownership on the server for all cart and order operations.
- Store secrets only in `.env` or `.env.local`. Never hardcode keys or commit `.env` files.

## Guardrails and Testing
- Enforce guardrails (allergens, diet preferences, budget limits, and prompt-injection filtering in restaurant descriptions) in TypeScript code, not just in LLM prompts.
- Write unit tests for all guardrail checks and order confirmation logic.

## Commits
- Use short, imperative commit messages that describe the change (for example: `Add allergen filter to dish search`, `Enforce cart ownership check`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
