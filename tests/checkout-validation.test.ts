import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { addToCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { evaluateOrderValidation, previewOrder } from "../lib/orders.ts";
import { createUser } from "../lib/store.ts";
import type { Cart, UserProfile } from "../lib/types.ts";

async function makeUser(overrides: Partial<UserProfile> = {}): Promise<UserProfile> {
  const id = `usr_chk_${crypto.randomUUID()}`;
  const u: UserProfile = {
    id,
    email: `${id}@test.local`,
    name: "Checkout User",
    address: "MG Road",
    city: "Bengaluru",
    diet: "veg",
    allergens: [],
    budget: 1000,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  await createUser({ ...u, passwordHash: "hash" });
  return u;
}

describe("priority 4: checkout preview validation checklist", () => {
  it("returns pass checks for safe within-budget cart and fail/unavailable checks for violations", async () => {
    const user = await makeUser({ diet: "veg", allergens: ["peanuts"], budget: 1000 });
    const openRest = getAllRestaurants().find((r) => r.is_open);
    assert.ok(openRest);
    const safeDish = getDishesByRestaurant(openRest.id).find(
      (d) => d.veg_type === "veg" && d.allergens.length === 0 && d.price <= 500
    );
    assert.ok(safeDish);

    await addToCart(user, safeDish.id, 1);
    const okPreview = await previewOrder(user);
    assert.equal(okPreview.ok, true);
    assert.ok(okPreview.validationChecks?.every((c) => c.status === "pass"));

    // Over-budget check -> blocked at preview with budget fail reason
    const lowBudgetUser = { ...user, budget: 10 };
    const lowPreview = await previewOrder(lowBudgetUser);
    assert.equal(lowPreview.ok, false);
    const budgetCheck = lowPreview.validationChecks?.find((c) => c.key === "budget");
    assert.equal(budgetCheck?.status, "fail");
    assert.ok(budgetCheck?.reason);

    // Unavailable dish check -> status "unavailable", never green "pass"
    const missingCart: Cart = {
      userId: user.id,
      restaurantId: openRest.id,
      restaurantName: openRest.name,
      items: [{ dishId: "D_MISSING", dishName: "Ghost Dish", price: 100, quantity: 1 }],
      subtotal: 100,
      updatedAt: new Date().toISOString(),
    };
    const missingVal = evaluateOrderValidation(missingCart, user);
    assert.equal(missingVal.safetyPassed, false);
    assert.equal(
      missingVal.checks.find((c) => c.key === "diet")?.status,
      "unavailable"
    );
  });
});
