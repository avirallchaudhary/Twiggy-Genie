# Test & QA Evidence

## 1. Automated Unit & Integration Suite
- **Command:** `npm test` (`node --test tests/*.test.ts`)
- **Result:** **103 passed, 0 failed, 0 skipped** across **35 suites**
- **Static & Build Checks:**
  - `npm run lint`: passed (0 errors)
  - `npx tsc --noEmit`: passed (0 errors)
  - `npm run build`: passed (39 Next.js routes built cleanly)

## 2. MCP Integration Verification
- **Command:** `node scripts/test-mcp.ts` (against local `next start` + Supabase PostgreSQL)
- **Result:** **14 / 14 checks passed**, including `401` on unauthenticated `/mcp`, `POST /api/eval/token`, exact 8 MCP tools, peanut allergen blocking, `preview_order` + `place_order` confirmation enforcement, `track_order`, `cancel_order`, and synthetic user cleanup.

## 3. Responsive Browser QA (`http://localhost:3012`)
Verified at **1440×900** (desktop) and **390×844** (mobile):
- **Routes checked:** `/`, `/search`, `/genie`, `/account`, `/cart`, `/checkout`, `/orders`, and `/restaurants/R001` (with `/cart`, `/checkout`, `/orders` verified in signed-out state).
- **Checks:**
  - HTTP `200` on all tested routes
  - `0` console errors and `0` HTTP `>= 400` asset failures
  - All loaded images rendered with non-zero bounding boxes; dishes without photos render fallback SVG cards
  - Debounced search on `/search`: typing `"dosa"` without pressing Enter updated `/search` to `/search?city=Bengaluru&q=dosa` within ~650ms and updated results
  - AVIF delivery confirmed via `/_next/image` (`content-type: image/avif`)
  - Favicon & branding: `/favicon.ico` (`200`), `/icon.png` (`200`), `/apple-icon.png` (`200`), `/icon.svg` (`404`), `/branding/twiggy-genie-logo.gif` (`200`, SHA-256 unchanged)

## 4. Production Health Audit (`https://twiggy-genie-pink-three.vercel.app`)
Read-only checks (no mutations, no real orders):
- `/api/health` → `200` (`{"ok":true,"status":"healthy","database":"connected"}`)
- `/api/session` → `200` (`{"user":null,"cart":null}`)
- `/api/search?city=Bengaluru&q=dosa` → `200`
- `/`, `/search?city=Bengaluru&q=dosa`, `/genie`, `/cart`, `/checkout`, `/orders`, `/account` → `200`
- `/mcp` (unauthenticated `POST`) → `401`
- Note: Production currently serves the previous commit; local polish/favicon/chat-rate-limit changes await explicit approval to commit, push, and deploy.
