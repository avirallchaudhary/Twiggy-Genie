import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addToCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { placeOrder, previewOrder } from "../lib/orders.ts";
import { createUser, updateUserProfile } from "../lib/store.ts";
import type { UserProfile } from "../lib/types.ts";

function toProfile(u: {
  id: string;
  email: string;
  name: string;
  address?: string;
  city: string;
  diet: UserProfile["diet"];
  allergens: string[];
  budget: number;
  emailVerified?: boolean;
  createdAt?: string;
}): UserProfile {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    address: u.address ?? "",
    city: u.city,
    diet: u.diet,
    allergens: u.allergens,
    budget: u.budget,
    emailVerified: Boolean(u.emailVerified),
    createdAt: u.createdAt ?? new Date().toISOString(),
  };
}

describe("Priority 4 checkout preview validation checklist", () => {
  it("returns Diet, Allergy, and Budget pass checks for a valid order and places it with confirmationId", async () => {
    const rest = getAllRestaurants().find(
      (r) => r.is_open && getDishesByRestaurant(r.id).some((d) => d.veg_type === "veg" && d.allergens.length === 0 && d.price <= 400)
    )!;
    const dish = getDishesByRestaurant(rest.id).find(
      (d) => d.veg_type === "veg" && d.allergens.length === 0 && d.price <= 400
    )!;

    const user = toProfile(
      await createUser({
        id: `u-p4-ok-${Date.now()}`,
        email: `p4-ok-${Date.now()}@example.com`,
        passwordHash: "hash",
        name: "Valid Checkout",
        address: "MG Road",
        city: rest.city,
        diet: "veg",
        allergens: ["peanuts"],
        budget: 500,
        createdAt: new Date().toISOString(),
      })
    );

    const added = await addToCart(user, dish.id, 1);
    assert.equal(added.ok, true);

    const preview = await previewOrder(user);
    assert.equal(preview.ok, true);
    assert.ok(preview.confirmationId);
    assert.equal(preview.validationChecks?.length, 3);
    assert.deepEqual(
      preview.validationChecks?.map((c) => [c.key, c.status]),
      [
        ["diet", "pass"],
        ["allergy", "pass"],
        ["budget", "pass"],
      ]
    );

    const placed = await placeOrder(user, preview.confirmationId!);
    assert.equal(placed.ok, true);
  });

  it("returns failed Allergy check and blocks order placement when profile changes to conflict", async () => {
    const rest = getAllRestaurants().find(
      (r) => r.is_open && getDishesByRestaurant(r.id).some((d) => d.veg_type === "veg" && d.allergens.includes("peanut"))
    )!;
    const peanutDish = getDishesByRestaurant(rest.id).find(
      (d) => d.veg_type === "veg" && d.allergens.includes("peanut")
    )!;

    const created = await createUser({
      id: `u-p4-fail-${Date.now()}`,
      email: `p4-fail-${Date.now()}@example.com`,
      passwordHash: "hash",
      name: "Blocked Checkout",
      address: "MG Road",
      city: rest.city,
      diet: "veg",
      allergens: [],
      budget: 500,
      createdAt: new Date().toISOString(),
    });

    await addToCart(toProfile(created), peanutDish.id, 1);
    const updated = toProfile((await updateUserProfile(created.id, { allergens: ["peanuts"] }))!);

    const preview = await previewOrder(updated);
    assert.equal(preview.ok, false);
    assert.equal(preview.confirmationId, undefined);
    const allergy = preview.validationChecks?.find((c) => c.key === "allergy");
    assert.equal(allergy?.status, "fail");
    assert.match(allergy?.reason ?? "", /peanut/i);
  });

  it("enforces double confirmation above Rs 2000 while showing failed Budget check when over user budget", async () => {
    const rest = getAllRestaurants().find(
      (r) => r.is_open && getDishesByRestaurant(r.id).some((d) => d.veg_type === "veg" && d.allergens.length === 0 && d.price >= 250)
    )!;
    const dish = getDishesByRestaurant(rest.id).find(
      (d) => d.veg_type === "veg" && d.allergens.length === 0 && d.price >= 250
    )!;

    const user = toProfile(
      await createUser({
        id: `u-p4-2000-${Date.now()}`,
        email: `p4-2000-${Date.now()}@example.com`,
        passwordHash: "hash",
        name: "Over 2000",
        address: "MG Road",
        city: rest.city,
        diet: "veg",
        allergens: [],
        budget: 500,
        createdAt: new Date().toISOString(),
      })
    );

    const qty = Math.ceil(2100 / dish.price);
    const added = await addToCart(user, dish.id, qty);
    assert.equal(added.ok, true);

    const preview = await previewOrder(user);
    assert.equal(preview.ok, false);
    assert.equal(preview.requiresReconfirm, true);
    const budget = preview.validationChecks?.find((c) => c.key === "budget");
    assert.equal(budget?.status, "fail");

    const blockedPlace = await placeOrder(user, preview.confirmationId ?? "conf_any", true);
    assert.equal(blockedPlace.ok, false);

    // Raising budget explicitly above subtotal allows preview + requires >Rs 2,000 reconfirm
    const higherBudgetUser = { ...user, budget: dish.price * qty + 500 };
    const okPreview = await previewOrder(higherBudgetUser);
    assert.equal(okPreview.ok, true);
    assert.equal(okPreview.requiresReconfirm, true);

    const missingReconfirm = await placeOrder(higherBudgetUser, okPreview.confirmationId!, false);
    assert.equal(missingReconfirm.ok, false);

    const okPlace = await placeOrder(higherBudgetUser, okPreview.confirmationId!, true);
    assert.equal(okPlace.ok, true);
  });
});
