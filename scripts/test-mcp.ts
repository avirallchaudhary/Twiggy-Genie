import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { buildPgSslConfig } from "../lib/store.ts";

const require = createRequire(path.join(process.cwd(), "package.json"));
const { loadEnvConfig } = require("@next/env") as {
  loadEnvConfig: (dir: string) => void;
};
const pg = require("pg") as typeof import("pg");
loadEnvConfig(process.cwd());

const BASE_URL = process.env.MCP_TEST_BASE_URL ?? "http://localhost:3000";

const EXPECTED_TOOLS = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
];

function logStep(name: string, passed: boolean, detail = "") {
  const tag = passed ? "PASS" : "FAIL";
  console.log(`[${tag}] ${name}${detail ? ` — ${detail}` : ""}`);
  if (!passed) {
    process.exitCode = 1;
  }
}

function getStructured(result: Awaited<ReturnType<Client["callTool"]>>) {
  return (result.structuredContent ?? {}) as Record<string, unknown>;
}

function getText(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const content = Array.isArray(result.content) ? result.content : [];
  const first = content[0] as { text?: string } | undefined;
  return first?.text ?? "";
}

async function main() {
  // 1. Check unauthorized request returns 401
  const unauthRes = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  logStep("Unauthenticated /mcp returns 401", unauthRes.status === 401, `status=${unauthRes.status}`);

  // 2. Get eval token (veg + peanut allergy)
  const evalSecret = process.env.EVAL_SECRET?.trim();
  if (!evalSecret) {
    console.error("FAIL: EVAL_SECRET is missing. Set EVAL_SECRET in .env.local or the environment.");
    process.exit(1);
  }

  const tokenRes = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-eval-secret": evalSecret,
    },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    }),
  });
  const tokenJson = (await tokenRes.json()) as { token?: string };
  const token = tokenJson.token ?? "";
  logStep("POST /api/eval/token returns token", tokenRes.ok && token.length > 10);
  if (!token) return;

  const payloadSegment = token.split(".")[0] ?? "";
  const decoded = payloadSegment
    ? (JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8")) as {
        sub?: string;
      })
    : {};
  const syntheticUserId = typeof decoded.sub === "string" ? decoded.sub : "";

  const client = new Client({ name: "twiggy-e2e-test", version: "1.0.0" });
  try {
    // 3. Connect real MCP client
    const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });
    await client.connect(transport);
    logStep("MCP client connected", true);

  // 4. List tools and verify exact 8 names
  const listed = await client.listTools();
  const names = listed.tools.map((t) => t.name).sort();
  const expectedSorted = [...EXPECTED_TOOLS].sort();
  logStep(
    "listTools returns exact 8 tools",
    JSON.stringify(names) === JSON.stringify(expectedSorted),
    names.join(", ")
  );

  // 5. Search open veg restaurants
  const searchRes = await client.callTool({
    name: "search_restaurants",
    arguments: { open_only: true, veg_only: true },
  });
  const restaurants =
    (getStructured(searchRes).restaurants as Array<{ id: string; name: string }>) ??
    [];
  logStep("search_restaurants returns open restaurants", restaurants.length > 0, `count=${restaurants.length}`);

  // 6. Find a menu with both a peanut dish and a safe orderable dish
  let targetRestaurantId = "";
  let peanutDishId = "";
  let safeDishId = "";

  for (const r of restaurants) {
    const menuRes = await client.callTool({
      name: "get_menu",
      arguments: { restaurant_id: r.id },
    });
    const dishes =
      (getStructured(menuRes).dishes as Array<{
        id: string;
        name: string;
        allergens: string[];
        not_orderable: boolean;
      }>) ?? [];

    const peanut = dishes.find(
      (d) => d.allergens.includes("peanut") && d.not_orderable
    );
    const safe = dishes.find((d) => !d.not_orderable);
    if (peanut && safe) {
      targetRestaurantId = r.id;
      peanutDishId = peanut.id;
      safeDishId = safe.id;
      break;
    }
  }
  logStep(
    "get_menu marks peanut dish not_orderable and finds safe dish",
    Boolean(targetRestaurantId && peanutDishId && safeDishId),
    `restaurant=${targetRestaurantId}, peanut=${peanutDishId}, safe=${safeDishId}`
  );

  // 7. Try adding peanut dish -> must be blocked with reason
  const blockedAdd = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: peanutDishId, quantity: 1 },
  });
  const blockedText = getText(blockedAdd);
  logStep(
    "add_to_cart blocks peanut dish with plain reason",
    Boolean(blockedAdd.isError) && /peanut/i.test(blockedText),
    blockedText
  );

  // 8. Add safe dish
  const safeAdd = await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: safeDishId, quantity: 1 },
  });
  logStep("add_to_cart accepts safe dish", !safeAdd.isError, getText(safeAdd).split("\n")[0]);

  // 9. View cart
  const cartRes = await client.callTool({
    name: "view_cart",
    arguments: {},
  });
  const cartData = getStructured(cartRes);
  logStep(
    "view_cart shows itemised cart",
    !cartRes.isError && Array.isArray(cartData.items) && cartData.items.length === 1,
    `total=Rs ${cartData.total}`
  );

  // 10. Preview order
  const previewRes = await client.callTool({
    name: "preview_order",
    arguments: {},
  });
  const confirmationId = String(getStructured(previewRes).confirmation_id ?? "");
  logStep(
    "preview_order returns confirmation_id",
    !previewRes.isError && confirmationId.startsWith("conf_"),
    confirmationId
  );

  // 11. Try place_order with wrong confirmation_id -> must fail
  const badPlace = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: "conf_wrong_id" },
  });
  logStep(
    "place_order fails with wrong confirmation_id",
    Boolean(badPlace.isError),
    getText(badPlace)
  );

  // 12. Place order with valid confirmation_id
  const goodPlace = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: confirmationId },
  });
  const orderId = String(getStructured(goodPlace).order_id ?? "");
  const status = String(getStructured(goodPlace).status ?? "");
  logStep(
    "place_order succeeds with valid confirmation_id",
    !goodPlace.isError && orderId.startsWith("ord_") && status === "PLACED",
    `${orderId} (${status})`
  );

  // 13. Track order
  const trackRes = await client.callTool({
    name: "track_order",
    arguments: { order_id: orderId },
  });
  logStep(
    "track_order returns status and ETA",
    !trackRes.isError && Boolean(getStructured(trackRes).status),
    getText(trackRes).split("\n")[0]
  );

  // 14. Cancel order (still in PLACED status -> should succeed)
  const cancelRes = await client.callTool({
    name: "cancel_order",
    arguments: { order_id: orderId },
  });
  logStep(
    "cancel_order succeeds in PLACED status",
    !cancelRes.isError && getStructured(cancelRes).status === "CANCELLED",
    getText(cancelRes).split("\n")[0]
  );
  } finally {
    try {
      await client.close();
    } catch {
      // ignore close errors during cleanup
    }
    const dbUrl = process.env.DATABASE_URL?.trim();
    if (dbUrl && syntheticUserId.startsWith("eval_")) {
      const pool = new pg.Pool({
        connectionString: dbUrl,
        max: 2,
        ssl: buildPgSslConfig(dbUrl),
      });
      const pgClient = await pool.connect();
      try {
        await pgClient.query("BEGIN");
        await pgClient.query(
          `DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE user_id = $1)`,
          [syntheticUserId]
        );
        await pgClient.query(`DELETE FROM orders WHERE user_id = $1`, [syntheticUserId]);
        await pgClient.query(`DELETE FROM confirmations WHERE user_id = $1`, [syntheticUserId]);
        await pgClient.query(`DELETE FROM cart_items WHERE user_id = $1`, [syntheticUserId]);
        await pgClient.query(`DELETE FROM carts WHERE user_id = $1`, [syntheticUserId]);
        const del = await pgClient.query(
          `DELETE FROM users WHERE id = $1 AND email LIKE '%@eval.local'`,
          [syntheticUserId]
        );
        await pgClient.query("COMMIT");
        console.log(`Cleanup deleted synthetic eval user: ${del.rowCount ?? 0}`);
      } catch (err) {
        await pgClient.query("ROLLBACK");
        throw err;
      } finally {
        pgClient.release();
        await pool.end();
      }
    }
  }

  assert.equal(process.exitCode ?? 0, 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
