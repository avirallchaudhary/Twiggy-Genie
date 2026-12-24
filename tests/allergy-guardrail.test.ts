import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { addToCart, clearUserCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { checkDishAllowed } from "../lib/guardrails.ts";
import { placeOrder, previewOrder } from "../lib/orders.ts";
import { createUser, updateUserProfile } from "../lib/store.ts";
import { executeCoreTool } from "../lib/tools.ts";
import type { Dish, UserProfile } from "../lib/types.ts";

async function makeUser(overrides: Partial<UserProfile> = {}): Promise<UserProfile> {
  const id = `usr_allergy_${crypto.randomUUID()}`;
  const u: UserProfile = {
    id,
    email: `${id}@test.local`,
    name: "Allergy User",
    address: "MG Road",
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanuts"],
    budget: 1000,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  await createUser({ ...u, passwordHash: "hash" });
  return u;
}

describe("priority 1: peanut allergy guardrail end-to-end", () => {
  it("normalizes peanut/peanuts in both directions", () => {
    const peanutDish: Dish = {
      id: "D_P1",
      restaurant_id: "R001",
      name: "Lemon Rice (Regular)",
      veg_type: "veg",
      jain_friendly: true,
      spice_level: 2,
      allergens: ["peanut"],
      price: 228,
      prep_minutes: 20,
      rating: 4.0,
    };
    assert.equal(
      checkDishAllowed(peanutDish, { diet: "veg", allergens: ["peanuts"] }).allowed,
      false
    );
    assert.equal(
      checkDishAllowed(
        { ...peanutDish, allergens: ["peanuts"] },
        { diet: "veg", allergens: ["peanut"] }
      ).allowed,
      false
    );
  });

  it("blocks peanut dishes in get_menu, add_to_cart, MCP tools, checkout preview, and place_order", async () => {
    const user = await makeUser({ diet: "veg", allergens: ["peanuts"] });
    const openRest = getAllRestaurants().find((r) => {
      if (!r.is_open) return false;
      const ds = getDishesByRestaurant(r.id);
      return ds.some((d) => d.veg_type === "veg" && d.allergens.includes("peanut"));
    });
    assert.ok(openRest);
    const peanutDish = getDishesByRestaurant(openRest.id).find(
      (d) => d.veg_type === "veg" && d.allergens.includes("peanut")
    )!;

    // 1. get_menu marks peanut dish not_orderable
    const menuRes = await executeCoreTool(user, "get_menu", {
      restaurant_id: openRest.id,
    });
    assert.equal(menuRes.ok, true);
    const menuDishes = menuRes.data.dishes as Array<{
      id: string;
      not_orderable: boolean;
      reason: string | null;
    }>;
    const flagged = menuDishes.find((d) => d.id === peanutDish.id);
    assert.equal(flagged?.not_orderable, true);
    assert.match(flagged?.reason ?? "", /peanut/i);

    // 2. Direct addToCart and MCP add_to_cart both block
    const directAdd = await addToCart(user, peanutDish.id, 1);
    assert.equal(directAdd.ok, false);

    const mcpAdd = await executeCoreTool(user, "add_to_cart", {
      dish_id: peanutDish.id,
      quantity: 1,
    });
    assert.equal(mcpAdd.ok, false);

    // 3. Existing cart item becomes invalid when profile adds peanuts allergy
    const noAllergyUser = await makeUser({ diet: "veg", allergens: [] });
    const addedBefore = await addToCart(noAllergyUser, peanutDish.id, 1);
    assert.equal(addedBefore.ok, true);

    const updatedProfile = await updateUserProfile(noAllergyUser.id, {
      allergens: ["peanuts"],
    });
    assert.ok(updatedProfile);

    const preview = await previewOrder(updatedProfile);
    assert.equal(preview.ok, false);
    assert.ok(
      preview.validationChecks?.some(
        (c) => c.key === "allergy" && c.status === "fail"
      )
    );

    const placed = await placeOrder(updatedProfile, "conf_any", true);
    assert.equal(placed.ok, false);

    await clearUserCart(noAllergyUser.id);
  });
});
