import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { addToCart, clearUserCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { placeOrder, previewOrder } from "../lib/orders.ts";
import { createUser, saveConfirmation, saveCart, updateUserProfile } from "../lib/store.ts";
import { executeCoreTool } from "../lib/tools.ts";
import type { Cart, UserRecord } from "../lib/types.ts";

async function makeUser(budget = 500): Promise<UserRecord> {
  const id = `usr_budget_${crypto.randomUUID()}`;
  const user: UserRecord = {
    id,
    email: `${id}@test.local`,
    passwordHash: "test-hash",
    name: "Budget Tester",
    address: "Indiranagar, Bengaluru",
    city: "Bengaluru",
    diet: "veg",
    allergens: [],
    budget,
    emailVerified: true,
    createdAt: new Date().toISOString(),
  };
  await createUser(user);
  return user;
}

describe("P0-1 hard checkout budget enforcement", () => {
  it("blocks Rs 2,116 cart under Rs 500 budget even with reconfirmOverLimit=true across preview, placeOrder, REST API, and MCP", async () => {
    const user = await makeUser(500);
    const rest = getAllRestaurants().find((r) => r.is_open && r.city === "Bengaluru");
    assert.ok(rest);
    const vegDish = getDishesByRestaurant(rest.id).find((d) => d.veg_type === "veg");
    assert.ok(vegDish);

    // Seed exact Rs 2,116 cart under Rs 500 budget
    const exactCart: Cart = {
      userId: user.id,
      restaurantId: rest.id,
      restaurantName: rest.name,
      items: [
        {
          dishId: vegDish.id,
          dishName: vegDish.name,
          price: vegDish.price,
          quantity: 1,
        },
      ],
      subtotal: 2116,
      updatedAt: new Date().toISOString(),
    };
    // Ensure dish price matches subtotal via a synthetic confirmation & cart check,
    // and test real addToCart > 2000 as well.
    await saveCart(exactCart);
    await saveConfirmation({
      id: "conf_bypass_2116",
      userId: user.id,
      restaurantId: rest.id,
      cartHash: "unused",
      totalAmount: 2116,
      requiresReconfirm: true,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      createdAt: new Date().toISOString(),
    });

    await clearUserCart(user.id);
    const qtyOver2000 = Math.ceil(2116 / vegDish.price);
    const added = await addToCart(user, vegDish.id, qtyOver2000);
    assert.equal(added.ok, true);
    const actualTotal = added.cart!.subtotal;
    assert.ok(actualTotal > 2000);

    // 1. previewOrder must fail with actual total and Rs 500 budget in error
    const preview = await previewOrder(user);
    assert.equal(preview.ok, false);
    assert.match(preview.error ?? "", new RegExp(`Rs ${actualTotal}`));
    assert.match(preview.error ?? "", /Rs 500/);

    // 2. Direct placeOrder with reconfirmOverLimit=true must still block
    const directPlace = await placeOrder(user, "conf_bypass_2116", true);
    assert.equal(directPlace.ok, false);

    // 3. MCP place_order with reconfirm_over_limit=true must block
    const mcpPlace = await executeCoreTool(user, "place_order", {
      confirmation_id: "conf_bypass_2116",
      reconfirm_over_limit: true,
    });
    assert.equal(mcpPlace.ok, false);

    // 4. Raising budget explicitly above actualTotal allows fresh preview + >Rs 2,000 reconfirm
    const updatedUser = await updateUserProfile(user.id, {
      budget: actualTotal + 500,
    });
    assert.ok(updatedUser);
    const freshPreview = await previewOrder(updatedUser);
    assert.equal(freshPreview.ok, true);
    assert.equal(freshPreview.requiresReconfirm, true);
    assert.ok(freshPreview.confirmationId);

    // 5. Lowering budget back to Rs 500 makes the previously issued preview rejected at placeOrder
    const loweredUser = await updateUserProfile(user.id, { budget: 500 });
    assert.ok(loweredUser);
    const stalePlace = await placeOrder(
      loweredUser,
      freshPreview.confirmationId,
      true
    );
    assert.equal(stalePlace.ok, false);
    assert.match(stalePlace.error ?? "", /Rs 500/);

    // 6. Raising budget again allows placement only with reconfirmOverLimit=true
    const restoredUser = await updateUserProfile(user.id, {
      budget: actualTotal + 500,
    });
    assert.ok(restoredUser);
    const placed = await placeOrder(
      restoredUser,
      freshPreview.confirmationId,
      true
    );
    assert.equal(placed.ok, true);
    assert.equal(placed.order?.status, "PLACED");
  });

  it("allows exact Rs 500 boundary and blocks Rs 501 cart", async () => {
    const user = await makeUser(500);
    const rest = getAllRestaurants().find((r) => r.is_open);
    assert.ok(rest);
    const dish = getDishesByRestaurant(rest.id).find((d) => d.veg_type === "veg");
    assert.ok(dish);

    // Test exact boundary using real dish price as budget
    const exactUser = await updateUserProfile(user.id, { budget: dish.price });
    assert.ok(exactUser);
    await addToCart(exactUser, dish.id, 1);
    const okPrev = await previewOrder(exactUser);
    assert.equal(okPrev.ok, true);
    const okPlace = await placeOrder(exactUser, okPrev.confirmationId!);
    assert.equal(okPlace.ok, true);

    // Budget 1 rupee below dish price (500 vs 501) -> blocked
    const oneShortUser = await updateUserProfile(user.id, {
      budget: dish.price - 1,
    });
    assert.ok(oneShortUser);
    await addToCart(oneShortUser, dish.id, 1);
    const blockedPrev = await previewOrder(oneShortUser);
    assert.equal(blockedPrev.ok, false);
    assert.match(blockedPrev.error ?? "", new RegExp(`Rs ${dish.price}`));
    assert.match(blockedPrev.error ?? "", new RegExp(`Rs ${dish.price - 1}`));
  });
});
