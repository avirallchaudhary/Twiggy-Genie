import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { addToCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { placeOrder, previewOrder } from "../lib/orders.ts";
import {
  getUsualRecommendation,
  setPreferenceMemoryEnabled,
} from "../lib/preferences.ts";
import { createUser } from "../lib/store.ts";
import type { UserProfile } from "../lib/types.ts";

async function makeUser(overrides: Partial<UserProfile> = {}): Promise<UserProfile> {
  const id = `usr_pref_${crypto.randomUUID()}`;
  const u: UserProfile = {
    id,
    email: `${id}@test.local`,
    name: "Pref User",
    address: "MG Road",
    city: "Bengaluru",
    diet: "nonveg",
    allergens: [],
    budget: 2000,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  await createUser({ ...u, passwordHash: "hash" });
  return u;
}

describe("evidence-based preference memory", () => {
  it("reports insufficient history when no repeated orders exist", async () => {
    const user = await makeUser();
    const rec = await getUsualRecommendation(user);
    assert.equal(rec.available, false);
    assert.match(rec.message, /don't have enough order history/i);
  });

  it("recommends a genuinely repeated dish, isolates per user, respects changed diet, and can be disabled", async () => {
    const userA = await makeUser({ diet: "nonveg" });
    const userB = await makeUser({ diet: "nonveg" });

    const openRest = getAllRestaurants().find((r) => {
      if (!r.is_open) return false;
      return getDishesByRestaurant(r.id).some((d) => d.veg_type === "nonveg");
    });
    assert.ok(openRest);
    const nonvegDish = getDishesByRestaurant(openRest.id).find(
      (d) => d.veg_type === "nonveg"
    )!;

    // Place 3 orders of nonvegDish for userA
    for (let i = 0; i < 3; i++) {
      await addToCart(userA, nonvegDish.id, 1);
      const prev = await previewOrder(userA);
      assert.ok(prev.confirmationId);
      await placeOrder(userA, prev.confirmationId, true);
    }

    const recA = await getUsualRecommendation(userA);
    assert.equal(recA.available, true);
    assert.equal(recA.orderCount, 3);
    assert.match(recA.message, /3 times/);

    // User B does not see User A's preference
    const recB = await getUsualRecommendation(userB);
    assert.equal(recB.available, false);

    // Changing userA to veg blocks the nonveg past favourite
    const recChanged = await getUsualRecommendation({ ...userA, diet: "veg" });
    assert.equal(recChanged.available, false);

    // Disabling preference memory stops recommendations
    setPreferenceMemoryEnabled(userA.id, false);
    const recDisabled = await getUsualRecommendation(userA);
    assert.equal(recDisabled.available, false);
    assert.equal(recDisabled.disabled, true);
  });
});
