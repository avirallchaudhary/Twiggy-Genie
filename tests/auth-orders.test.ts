import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  createUser,
  findUserByVerificationToken,
  getCart,
  getOrder,
  markEmailVerified,
} from "../lib/store.ts";
import { addToCart } from "../lib/cart.ts";
import {
  cancelOrder,
  computeSimulatedStatus,
  placeOrder,
  previewOrder,
} from "../lib/orders.ts";
import { searchDishes } from "../lib/search.ts";
import { getDishesByRestaurant, getAllRestaurants } from "../lib/data.ts";
import type { Order, UserProfile, UserRecord } from "../lib/types.ts";

function makeUser(overrides: Partial<UserRecord> = {}): UserRecord {
  const id = overrides.id ?? `usr_${crypto.randomUUID()}`;
  return {
    id,
    email: overrides.email ?? `${id}@example.com`,
    passwordHash: "hash",
    name: "Test User",
    address: "100 Main Road",
    city: "Bengaluru",
    diet: "veg",
    allergens: [],
    budget: 1000,
    emailVerified: true,
    verificationToken: null,
    verificationExpiresAt: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("email verification store flow", () => {
  it("stores unverified user and marks verified via token", async () => {
    const token = `tok_${crypto.randomUUID()}`;
    const user = makeUser({
      emailVerified: false,
      verificationToken: token,
      verificationExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    await createUser(user);
    const found = await findUserByVerificationToken(token);
    assert.ok(found);
    assert.equal(found.emailVerified, false);

    const verified = await markEmailVerified(found.id);
    assert.ok(verified);
    assert.equal(verified.emailVerified, true);
    assert.equal(verified.verificationToken, null);

    const reused = await findUserByVerificationToken(token);
    assert.equal(reused, null);

    const doubleVerify = await markEmailVerified(found.id);
    assert.equal(doubleVerify, null);
  });
});

describe("user isolation for carts and orders", () => {
  it("isolates carts and orders per user", async () => {
    const userA: UserProfile = makeUser({ diet: "nonveg", budget: 2000 });
    const userB: UserProfile = makeUser({ diet: "nonveg", budget: 2000 });

    const openRest = getAllRestaurants().find((r) => r.is_open);
    assert.ok(openRest);
    const dish = getDishesByRestaurant(openRest.id)[0];
    assert.ok(dish);

    const addRes = await addToCart(userA, dish.id, 1);
    assert.equal(addRes.ok, true);

    const cartB = await getCart(userB.id);
    assert.equal(cartB.items.length, 0);

    const prev = await previewOrder(userA);
    assert.equal(prev.ok, true);
    assert.ok(prev.confirmationId);

    const placed = await placeOrder(userA, prev.confirmationId);
    assert.equal(placed.ok, true);
    assert.ok(placed.order);

    const otherView = await getOrder(placed.order.id, userB.id);
    assert.equal(otherView, null);

    const otherCancel = await cancelOrder(userB.id, placed.order.id);
    assert.equal(otherCancel.ok, false);
  });
});

describe("combined search filters and deduplication", () => {
  it("applies veg, allergen exclusion, and maxPrice together with unique dish IDs", () => {
    const results = searchDishes({
      vegType: "veg",
      excludeAllergens: ["dairy"],
      maxPrice: 300,
    });

    const seenIds = new Set<string>();
    for (const d of results) {
      assert.equal(d.veg_type, "veg");
      assert.ok(d.price <= 300, `Expected <= 300, got ${d.price}`);
      assert.equal(
        d.allergens.some((a) => a.toLowerCase() === "dairy"),
        false,
        `Dish ${d.name} unexpectedly contains dairy`
      );
      assert.equal(seenIds.has(d.id), false, `Duplicate dish id ${d.id}`);
      seenIds.add(d.id);
    }
  });
});

describe("order lifecycle simulation and cancellation", () => {
  it("transitions status by elapsed time and preserves CANCELLED", () => {
    const baseMs = Date.UTC(2026, 0, 1, 12, 0, 0);
    const order: Order = {
      id: "ord_sim_test",
      userId: "usr_sim",
      restaurantId: "R001",
      restaurantName: "Test Kitchen",
      items: [],
      totalAmount: 250,
      status: "PLACED",
      placedAt: new Date(baseMs).toISOString(),
      cancelledAt: null,
    };

    assert.equal(computeSimulatedStatus(order, baseMs + 30_000), "PLACED");
    assert.equal(computeSimulatedStatus(order, baseMs + 2 * 60_000), "ACCEPTED");
    assert.equal(computeSimulatedStatus(order, baseMs + 5 * 60_000), "PREPARING");
    assert.equal(computeSimulatedStatus(order, baseMs + 10 * 60_000), "OUT_FOR_DELIVERY");
    assert.equal(computeSimulatedStatus(order, baseMs + 20 * 60_000), "DELIVERED");

    const cancelledOrder: Order = {
      ...order,
      status: "CANCELLED",
      cancelledAt: new Date(baseMs + 45_000).toISOString(),
    };
    assert.equal(computeSimulatedStatus(cancelledOrder, baseMs + 20 * 60_000), "CANCELLED");
  });
});
