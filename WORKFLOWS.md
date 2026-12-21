# WORKFLOWS.md

How we develop, test, and ship Twiggy Genie.

## Daily Phases
We build in focused daily steps rather than all at once:
- **Day 1**: Project scaffold, docs, dataset import, env/git setup, minimal landing shell.
- **Day 2+**: Database schema, shared core commerce logic, `/mcp` server (8 tools), Genie streaming chat, guardrails, and tests.

## Running Locally
Start the development server:
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

## Checks Before Commit
Run all three checks before committing code:
```bash
npm run lint
npx tsc --noEmit
npm run build
```
Once tests are added, run the test suite here as well.

## Deployment
- Target host: **Vercel**.
- Configure `DATABASE_URL`, `GEMINI_API_KEY`, and `AUTH_SECRET` in Vercel environment variables and locally in `.env.local` (never committed).

## Evaluation
- An evaluation script will be added in a later phase to test tool calls, Hinglish queries, voice input, and guardrail enforcement against `data/intents.json`.
