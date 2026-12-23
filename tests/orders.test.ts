import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  addToCart,
  clearUserCart,
  MAX_CART_ITEM_QUANTITY,
  updateCartQuantity,
} from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { cancelOrder, placeOrder, previewOrder } from "../lib/orders.ts";
import { createUser, getConfirmation, saveConfirmation } from "../lib/store.ts";
import type { UserProfile } from "../lib/types.ts";

async function makeTestUser(
  overrides: Partial<UserProfile> = {}
): Promise<UserProfile> {
  const id = `usr_test_${crypto.randomUUID()}`;
  const user: UserProfile = {
    id,
    email: `${id}@test.local`,
    name: "Test User",
    address: "100 Feet Road",
    city: "Bengaluru",
    diet: "nonveg",
    allergens: [],
    budget: 5000,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  await createUser({ ...user, passwordHash: "not-used-in-unit-test" });
  return user;
}

function getOpenRestaurantWithVegDish() {
  for (const r of getAllRestaurants()) {
    if (!r.is_open) continue;
    const dish = getDishesByRestaurant(r.id).find((d) => d.veg_type === "veg");
    if (dish) return { restaurant: r, dish };
  }
  throw new Error("No open restaurant with a veg dish found in dataset.");
}

describe("cart and order confirmation flow", () => {
  it("blocks adding items from a closed restaurant", async () => {
    const user = await makeTestUser();
    const closed = getAllRestaurants().find((r) => !r.is_open);
    if (!closed) {
      // Dataset may have all restaurants open; skip gracefully if none closed.
      return;
    }
    const dish = getDishesByRestaurant(closed.id)[0];
    assert.ok(dish);

    const res = await addToCart(user, dish.id, 1);
    assert.equal(res.ok, false);
    assert.match(res.error ?? "", /closed/i);
  });

  it("blocks adding from a second restaurant until cart is cleared", async () => {
    const user = await makeTestUser();
    const openOnes = getAllRestaurants().filter((r) => r.is_open);
    assert.ok(openOnes.length >= 2);

    const firstDish = getDishesByRestaurant(openOnes[0].id)[0];
    const secondDish = getDishesByRestaurant(openOnes[1].id)[0];
    assert.ok(firstDish && secondDish);

    const firstAdd = await addToCart(user, firstDish.id, 1);
    assert.equal(firstAdd.ok, true);

    const secondAdd = await addToCart(user, secondDish.id, 1);
    assert.equal(secondAdd.ok, false);
    assert.match(secondAdd.error ?? "", /clear your cart/i);
  });

  it("fails placeOrder without a confirmationId", async () => {
    const user = await makeTestUser();
    const { dish } = getOpenRestaurantWithVegDish();
    await addToCart(user, dish.id, 1);

    const res = await placeOrder(user, "");
    assert.equal(res.ok, false);
    assert.match(res.error ?? "", /confirmationId/i);
  });

  it("fails placeOrder when confirmation is expired", async () => {
    const user = await makeTestUser();
    const { dish } = getOpenRestaurantWithVegDish();
    await addToCart(user, dish.id, 1);

    const preview = await previewOrder(user);
    assert.equal(preview.ok, true);
    assert.ok(preview.confirmationId);

    const stored = await getConfirmation(preview.confirmationId, user.id);
    assert.ok(stored);
    await saveConfirmation({
      ...stored,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });

    const res = await placeOrder(user, preview.confirmationId);
    assert.equal(res.ok, false);
    assert.match(res.error ?? "", /expired/i);
  });

  it("fails placeOrder when cart changes after previewOrder", async () => {
    const user = await makeTestUser();
    const { dish } = getOpenRestaurantWithVegDish();
    await addToCart(user, dish.id, 1);

    const preview = await previewOrder(user);
    assert.equal(preview.ok, true);
    assert.ok(preview.confirmationId);

    await addToCart(user, dish.id, 1);

    const res = await placeOrder(user, preview.confirmationId);
    assert.equal(res.ok, false);
    assert.match(res.error ?? "", /cart changed/i);
  });

  it("requires explicit reconfirmOverLimit when total exceeds Rs 2000", async () => {
    const user = await makeTestUser();
    const { dish } = getOpenRestaurantWithVegDish();
    const qty = Math.ceil(2100 / dish.price);
    await addToCart(user, dish.id, qty);

    const preview = await previewOrder(user);
    assert.equal(preview.ok, true);
    assert.equal(preview.requiresReconfirm, true);
    assert.ok(preview.confirmationId);

    const blocked = await placeOrder(user, preview.confirmationId, false);
    assert.equal(blocked.ok, false);
    assert.match(blocked.error ?? "", /re-confirmation/i);

    const placed = await placeOrder(user, preview.confirmationId, true);
    assert.equal(placed.ok, true);
    assert.equal(placed.order?.status, "PLACED");
  });

  it("allows cancel only in PLACED or ACCEPTED and blocks later stages", async () => {
    const user = await makeTestUser();
    const { dish } = getOpenRestaurantWithVegDish();
    await addToCart(user, dish.id, 1);

    const preview = await previewOrder(user);
    assert.ok(preview.confirmationId);
    const placed = await placeOrder(user, preview.confirmationId, true);
    assert.equal(placed.ok, true);
    assert.ok(placed.order);

    const placedAtMs = Date.parse(placed.order.placedAt);

    // 4 minutes elapsed -> PREPARING -> cancel must fail
    const tooLate = await cancelOrder(
      user.id,
      placed.order.id,
      placedAtMs + 4 * 60 * 1000
    );
    assert.equal(tooLate.ok, false);
    assert.match(tooLate.error ?? "", /PREPARING/);

    // 1.5 minutes elapsed -> ACCEPTED -> cancel must succeed
    const inTime = await cancelOrder(
      user.id,
      placed.order.id,
      placedAtMs + 90 * 1000
    );
    assert.equal(inTime.ok, true);
    assert.equal(inTime.order?.status, "CANCELLED");

    await clearUserCart(user.id);
  });

  it("rejects excessive dish quantities on add and update", async () => {
    const user = await makeTestUser();
    const { dish } = getOpenRestaurantWithVegDish();

    const tooMany = await addToCart(user, dish.id, MAX_CART_ITEM_QUANTITY + 1);
    assert.equal(tooMany.ok, false);
    assert.match(tooMany.error ?? "", /cannot exceed/i);

    const okFirst = await addToCart(user, dish.id, 30);
    assert.equal(okFirst.ok, true);

    const overflowAdd = await addToCart(user, dish.id, 25);
    assert.equal(overflowAdd.ok, false);
    assert.match(overflowAdd.error ?? "", /cannot exceed/i);

    const overflowUpdate = await updateCartQuantity(
      user,
      dish.id,
      MAX_CART_ITEM_QUANTITY + 5
    );
    assert.equal(overflowUpdate.ok, false);
    assert.match(overflowUpdate.error ?? "", /cannot exceed/i);

    await clearUserCart(user.id);
  });
});
