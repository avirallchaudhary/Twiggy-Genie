import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatDeliveryAddress } from "../components/address.ts";
import { deriveOverBudgetBy } from "../components/cart-budget.ts";
import { addToCart, clearUserCart, viewCart } from "../lib/cart.ts";
import { getDishesByRestaurant } from "../lib/data.ts";
import type { UserProfile } from "../lib/types.ts";

describe("Batch 2 audit fixes", () => {
  it("formats delivery address without duplicating city name (case-insensitive segment match)", () => {
    assert.equal(
      formatDeliveryAddress("MG Road, Bengaluru", "Bengaluru"),
      "MG Road, Bengaluru"
    );
    assert.equal(
      formatDeliveryAddress("MG Road, bengaluru", "Bengaluru"),
      "MG Road, bengaluru"
    );
    assert.equal(
      formatDeliveryAddress("MG Road, BENGALURU ", "bengaluru"),
      "MG Road, BENGALURU"
    );
    assert.equal(
      formatDeliveryAddress("Mumbai Highway, Pune", "Mumbai"),
      "Mumbai Highway, Pune, Mumbai"
    );
    assert.equal(
      formatDeliveryAddress("Bengaluru Palace Road", "Bengaluru"),
      "Bengaluru Palace Road, Bengaluru"
    );
    assert.equal(
      formatDeliveryAddress("12 Indiranagar 100ft Rd", "Bengaluru"),
      "12 Indiranagar 100ft Rd, Bengaluru"
    );
    assert.equal(
      formatDeliveryAddress("", "Bengaluru"),
      "City centre, Bengaluru"
    );
  });

  it("rejects adding items from a closed restaurant", async () => {
    const user: UserProfile = {
      id: "batch2_closed_test",
      email: "batch2_closed@example.invalid",
      name: "Test User",
      address: "MG Road",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
      budget: 500,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };
    const closedDish = getDishesByRestaurant("R013")[0];
    assert.ok(closedDish);
    const res = await addToCart(user, closedDish.id, 1);
    assert.equal(res.ok, false);
    assert.match(res.error ?? "", /closed/i);
  });

  it("reports diet and allergen violations in viewCart after profile changes", async () => {
    const userId = `batch2_cart_${Date.now()}`;
    const initialUser: UserProfile = {
      id: userId,
      email: `${userId}@example.invalid`,
      name: "Test User",
      address: "MG Road, Bengaluru",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
      budget: 500,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };

    // Add Peanut Chikki (D1154) when peanut allergen is not set
    const addRes = await addToCart(initialUser, "D1154", 1);
    assert.equal(addRes.ok, true);

    // Enable peanut allergen and switch to jain diet
    const updatedUser: UserProfile = {
      ...initialUser,
      diet: "jain",
      allergens: ["peanut"],
    };
    const viewed = await viewCart(updatedUser);
    assert.equal(viewed.ok, true);
    assert.ok(viewed.blockedError);
    assert.match(viewed.blockedError ?? "", /Peanut Chikki/i);
    const allergyCheck = viewed.validationChecks?.find(
      (c) => c.key === "allergy"
    );
    assert.equal(allergyCheck?.status, "fail");
    assert.match(allergyCheck?.reason ?? "", /Peanut Chikki/i);

    await clearUserCart(userId);
  });

  it("synchronizes overBudgetBy from authoritative server validationChecks", () => {
    assert.equal(
      deriveOverBudgetBy(
        151,
        [
          {
            key: "budget",
            label: "Budget",
            status: "fail",
            reason: "Cart total Rs 151 exceeds your Rs 100 budget.",
          },
        ],
        500
      ),
      51
    );
    assert.equal(
      deriveOverBudgetBy(
        151,
        [{ key: "budget", label: "Budget", status: "pass", reason: null }],
        100
      ),
      0
    );
  });
});
