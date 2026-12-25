import assert from "node:assert/strict";
import test from "node:test";
import { runAgentTurn, type AgentEvent } from "../lib/agent.ts";
import {
  reconcileTurnCards,
  type CanonicalMenuRecord,
} from "../lib/card-sync.ts";
import { executeCoreTool } from "../lib/tools.ts";
import { createUser } from "../lib/store.ts";
import type { UserRecord } from "../lib/types.ts";

function makeMenu(
  restaurantId: string,
  restaurantName: string,
  dishes: CanonicalMenuRecord["dishes"]
): CanonicalMenuRecord {
  return {
    restaurant_id: restaurantId,
    restaurant_name: restaurantName,
    cuisine: "North Indian",
    rating: 4.4,
    eta_minutes: 25,
    is_open: true,
    dishes,
  };
}

function makeDish(
  id: string,
  name: string,
  price: number,
  jainFriendly = true
): CanonicalMenuRecord["dishes"][number] {
  return {
    id,
    name,
    price,
    veg_type: "veg",
    jain_friendly: jainFriendly,
    allergens: [],
    prep_minutes: 15,
    rating: 4.5,
    eta_minutes: 25,
    not_orderable: false,
    reason: null,
  };
}

test("P0-1: text/card reconciliation matches canonical dishes, rejects mismatches, and enforces budget", () => {
  const menuA = makeMenu("R001", "Spice Hub", [
    makeDish("D0001", "Dal Tadka", 180),
  ]);
  const menuB = makeMenu("R002", "Royal Kitchen", [
    makeDish("D0002", "Paneer Maharaja", 390),
  ]);

  // 1. Text says Dish A, tool returned Dish A -> card shows Dish A
  const exact = reconcileTurnCards(
    "You can try Dal Tadka for Rs 180 from Spice Hub.",
    [menuA, menuB],
    [],
    250
  );
  assert.ok(exact);
  assert.equal(exact.tool, "get_menu");
  const exactDishes = exact.data.dishes as CanonicalMenuRecord["dishes"];
  assert.equal(exactDishes.length, 1);
  assert.equal(exactDishes[0].id, "D0001");
  assert.equal(exactDishes[0].price, 180);
  assert.equal(exactDishes[0].over_budget_note, null);

  // 2. Text mentions Dish A, but tool only returned Dish B -> never substitute Dish B
  const mismatch = reconcileTurnCards(
    "I recommend Dal Tadka for Rs 180.",
    [menuB],
    [],
    250
  );
  assert.equal(mismatch, null);

  // 3. Dish exceeds active budget -> over_budget_note set (never qualifies as Under your budget)
  const overBudget = reconcileTurnCards(
    "Royal Kitchen has Paneer Maharaja for Rs 390.",
    [menuB],
    [],
    250
  );
  assert.ok(overBudget);
  const overDishes = overBudget.data.dishes as CanonicalMenuRecord["dishes"];
  assert.equal(overDishes[0].id, "D0002");
  assert.match(String(overDishes[0].over_budget_note), /Over Rs 250 budget/i);

  // 4. Multiple recommendations -> each card matches its own canonical tool result
  const multi = reconcileTurnCards(
    "Try Paneer Maharaja or Dal Tadka.",
    [menuA, menuB],
    [],
    500
  );
  assert.ok(multi);
  const multiDishes = multi.data.dishes as CanonicalMenuRecord["dishes"];
  assert.deepEqual(
    multiDishes.map((d) => d.id),
    ["D0002", "D0001"]
  );

  // 5. Fresh turn with no matching menu does not leak previous-turn cards
  const freshTurn = reconcileTurnCards(
    "No matching dishes were found in Bengaluru within Rs 50.",
    [],
    [],
    50
  );
  assert.equal(freshTurn, null);
});

test("P0-2: Jain search, Genie recommendations, empty-case honesty, and cart guardrails", async () => {
  const jainUser: UserRecord = {
    id: `u_jain_${crypto.randomUUID()}`,
    email: `jain_${crypto.randomUUID()}@example.com`,
    passwordHash: "test-hash",
    name: "Jain Tester",
    address: "Indiranagar, Bengaluru",
    city: "Bengaluru",
    diet: "jain",
    allergens: [],
    budget: 500,
    emailVerified: true,
    createdAt: new Date().toISOString(),
  };
  await createUser(jainUser);

  // 1. Canonical search_restaurants with diet=jain or query='jain' returns qualifying restaurants
  const searchByDiet = await executeCoreTool(jainUser, "search_restaurants", {
    city: "Bengaluru",
    open_only: true,
  });
  assert.equal(searchByDiet.ok, true);
  const rests = searchByDiet.data.restaurants as Array<{ id: string }>;
  assert.ok(rests.length > 0, "Expected Jain-capable restaurants in Bengaluru");

  const searchByQuery = await executeCoreTool(jainUser, "search_restaurants", {
    city: "Mumbai",
    query: "jain",
    open_only: true,
  });
  assert.equal(searchByQuery.ok, true);
  assert.ok(
    (searchByQuery.data.restaurants as unknown[]).length > 0,
    "query='jain' must match jain_friendly metadata rather than dish names"
  );

  // 2. Genie turn (demo fallback when GEMINI_API_KEY unset for deterministic test) returns real Jain dishes
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const events: AgentEvent[] = [];
    const reply = await runAgentTurn(
      jainUser,
      [{ role: "user", content: "Jain khana dikhao" }],
      (ev) => events.push(ev)
    );
    assert.ok(!/no\s+matching|nahi\s+mil/i.test(reply), `Unexpected negative reply: ${reply}`);
    const cardEv = events.find((e) => e.type === "cards" && Array.isArray(e.data?.dishes));
    assert.ok(cardEv, "Expected dish cards event for Jain query");
    const cards = cardEv.data!.dishes as Array<{
      id: string;
      veg_type: string;
      jain_friendly: boolean;
      not_orderable: boolean;
    }>;
    assert.ok(cards.length > 0);
    for (const d of cards) {
      assert.equal(d.veg_type, "veg");
      assert.equal(d.jain_friendly, true);
      assert.equal(d.not_orderable, false);
    }

    // 3. Impossible budget -> truthful refusal without fabricated availability
    const impossibleReply = await runAgentTurn(
      jainUser,
      [{ role: "user", content: "Jain food under ₹5" }],
      () => {}
    );
    assert.match(impossibleReply, /no\s+dishes|available\s+nahi|cheapest/i);

    // 4. Cart addition preserves Jain guardrail: allows returned Jain dish, blocks non-Jain dish
    const safeAdd = await executeCoreTool(jainUser, "add_to_cart", {
      dish_id: cards[0].id,
      quantity: 1,
    });
    assert.equal(safeAdd.ok, true);

    const menu = await executeCoreTool(jainUser, "get_menu", {
      restaurant_id: rests[0].id,
    });
    const nonJain = (
      menu.data.dishes as Array<{ id: string; jain_friendly: boolean }>
    ).find((d) => !d.jain_friendly);
    if (nonJain) {
      const blockedAdd = await executeCoreTool(jainUser, "add_to_cart", {
        dish_id: nonJain.id,
        quantity: 1,
      });
      assert.equal(blockedAdd.ok, false);
      assert.match(blockedAdd.summary, /jain/i);
    }
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});
