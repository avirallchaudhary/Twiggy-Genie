import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAdminUser } from "../lib/auth.ts";
import { searchDishes, searchRestaurants } from "../lib/search.ts";
import type { UserProfile } from "../lib/types.ts";

describe("search, budget, and role access", () => {
  it("under Rs 50 returns only dishes priced Rs 50 or less", () => {
    const dishes = searchDishes({ city: "Bengaluru", maxPrice: 50 });
    for (const d of dishes) {
      assert.ok(d.price <= 50, `Expected price <= 50, got ${d.price}`);
    }
  });

  it("under Rs 100 returns only dishes priced Rs 100 or less", () => {
    const dishes = searchDishes({ city: "Bengaluru", maxPrice: 100 });
    assert.ok(dishes.length > 0);
    for (const d of dishes) {
      assert.ok(d.price <= 100, `Expected price <= 100, got ${d.price}`);
    }
  });

  it("returns empty array when no dish matches impossible query", () => {
    const dishes = searchDishes({
      city: "Bengaluru",
      query: "nonexistent_dish_xyz_999",
    });
    assert.equal(dishes.length, 0);
  });

  it("finds actual restaurants and dishes for South Indian in Bengaluru", () => {
    const restaurants = searchRestaurants({
      city: "Bengaluru",
      cuisine: "South Indian",
    });
    const dishes = searchDishes({
      city: "Bengaluru",
      cuisine: "South Indian",
    });
    assert.ok(restaurants.length > 0);
    assert.ok(dishes.length > 0);
  });

  it("blocks ordinary customers from admin access and allows admins", () => {
    const customer: UserProfile = {
      id: "u1",
      email: "user@example.com",
      name: "User",
      address: "",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
      budget: 500,
      role: "customer",
      createdAt: new Date().toISOString(),
    };
    const admin: UserProfile = { ...customer, id: "a1", role: "admin" };
    assert.equal(isAdminUser(null), false);
    assert.equal(isAdminUser(customer), false);
    assert.equal(isAdminUser(admin), true);
  });
});

describe("Batch 2B search ranking and total counts", () => {
  it("prioritizes direct dish-name matches ahead of restaurant-only matches", () => {
    const dishes = searchDishes({ city: "Bengaluru", query: "dosa" });
    assert.ok(dishes.length > 0);
    assert.equal(dishes[0]?.matchReason, "dish");
    assert.ok(dishes[0]?.name.toLowerCase().includes("dosa"));

    const allBengaluruDishes = searchDishes({ city: "Bengaluru" });
    assert.ok(allBengaluruDishes.length > 40, "Expected total Bengaluru dishes > 40 slice");
  });

  it("preserves restaurant-name discovery and combined filter enforcement", () => {
    const restMatches = searchDishes({
      city: "Bengaluru",
      query: "Chaat Hub",
      vegType: "veg",
      maxPrice: 300,
    });
    assert.ok(restMatches.length > 0);
    for (const d of restMatches) {
      assert.equal(d.veg_type, "veg");
      assert.ok(d.price <= 300);
      assert.ok(d.restaurantName.toLowerCase().includes("chaat hub"));
    }
  });
});
