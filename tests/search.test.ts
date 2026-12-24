import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAdminUser } from "../lib/auth.ts";
import {
  isSupportedCity,
  searchDishes,
  searchRestaurants,
} from "../lib/search.ts";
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

describe("competition readiness search, cuisines, dedupe, sorting, and cities", () => {
  it("returns dishes for Biryani, Healthy, and Seafood cuisine filters in cities that serve them", () => {
    assert.ok(searchDishes({ city: "Mumbai", cuisine: "Biryani" }).length > 0);
    assert.ok(searchDishes({ city: "Mumbai", cuisine: "Healthy" }).length > 0);
    assert.ok(searchDishes({ city: "Mumbai", cuisine: "Seafood" }).length > 0);
  });

  it("handles biryani, sweet, salad, paneer, chicken, pizza, and coffee queries accurately", () => {
    const biryani = searchDishes({ city: "Mumbai", query: "biryani" });
    assert.ok(biryani.length > 0);
    assert.ok(biryani[0].name.toLowerCase().includes("biryani"));

    const sweet = searchDishes({ city: "Bengaluru", query: "sweet" });
    assert.ok(sweet.length > 0);
    assert.ok(!sweet[0].name.toLowerCase().includes("dosa"));

    const salad = searchDishes({ city: "Mumbai", query: "salad" });
    assert.ok(salad.length > 0);
    assert.ok(salad[0].name.toLowerCase().includes("salad"));

    for (const term of ["paneer", "chicken"]) {
      const found = searchDishes({ city: "Bengaluru", query: term });
      assert.ok(found.length > 0, `Expected results for ${term}`);
      assert.ok(found[0].name.toLowerCase().includes(term));
    }

    assert.equal(searchDishes({ query: "pizza" }).length, 0);
    assert.equal(searchDishes({ query: "coffee" }).length, 0);
  });

  it("deduplicates exact same dish name within a restaurant while keeping variants", () => {
    const paneer = searchDishes({ city: "Bengaluru", query: "paneer" });
    const seen = new Set<string>();
    for (const d of paneer) {
      const key = `${d.restaurant_id}|${d.name.trim().toLowerCase()}`;
      assert.equal(seen.has(key), false, `Duplicate dish in restaurant: ${key}`);
      seen.add(key);
    }
  });

  it("sorts by price_asc, price_desc, and rating_desc", () => {
    const asc = searchDishes({ city: "Bengaluru", sort: "price_asc" });
    assert.ok(asc.length > 2 && asc[0].price <= asc[1].price);

    const desc = searchDishes({ city: "Bengaluru", sort: "price_desc" });
    assert.ok(desc.length > 2 && desc[0].price >= desc[1].price);

    const rated = searchDishes({ city: "Bengaluru", sort: "rating_desc" });
    assert.ok(rated.length > 2 && rated[0].rating >= rated[1].rating);

    const fastest = searchDishes({ city: "Bengaluru", sort: "eta_asc" });
    assert.ok(
      fastest.length > 2 &&
        fastest[0].deliveryEtaMinutes <= fastest[1].deliveryEtaMinutes
    );
  });

  it("validates the six supported cities and rejects unsupported cities", () => {
    for (const c of ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"]) {
      assert.equal(isSupportedCity(c), true);
    }
    assert.equal(isSupportedCity("Jaipur"), false);
  });

  it("does not return unrelated desserts for 'biryani' in Bengaluru while preserving restaurant-name search", () => {
    const blrBiryani = searchDishes({ city: "Bengaluru", query: "biryani" });
    assert.equal(blrBiryani.length, 0);

    const mumbaiBiryani = searchDishes({ city: "Mumbai", query: "biryani" });
    assert.ok(mumbaiBiryani.length > 0);
    assert.equal(mumbaiBiryani[0].matchReason, "dish");
    assert.ok(mumbaiBiryani[0].name.toLowerCase().includes("biryani"));

    const restNameMatches = searchDishes({ city: "Bengaluru", query: "Chaat Hub" });
    assert.ok(restNameMatches.length > 0);
    assert.ok(restNameMatches.every((d) => d.restaurantName.toLowerCase().includes("chaat hub")));

    assert.equal(searchDishes({ city: "Bengaluru", query: "NoSuchRestaurantXYZ" }).length, 0);
  });

  it("never maps Jeera Rice to Biryani category and keeps cuisine filter consistent with query", () => {
    const blrBiryaniCategory = searchDishes({ city: "Bengaluru", cuisine: "Biryani" });
    assert.equal(blrBiryaniCategory.length, 0);
    assert.equal(
      blrBiryaniCategory.some((d) => d.name.toLowerCase().includes("jeera rice")),
      false
    );

    const hydBiryaniCategory = searchDishes({ city: "Hyderabad", cuisine: "Biryani" });
    const hydBiryaniQuery = searchDishes({ city: "Hyderabad", query: "biryani" });
    assert.ok(hydBiryaniCategory.length > 0);
    assert.ok(hydBiryaniQuery.length > 0);
    assert.ok(hydBiryaniQuery.every((d) => d.name.toLowerCase().includes("biryani")));
  });
});
