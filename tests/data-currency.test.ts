import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseIndianCurrencyAmount } from "../lib/currency.ts";
import {
  collapseRedundantRegularVariants,
  getCityCategorySummary,
  getMenu,
} from "../lib/search.ts";

describe("Priority 1, 2 & 7: category counts, regular dedupe, and Indian currency", () => {
  it("reports zero Biryani/Healthy/Seafood in Bengaluru and real counts in Hyderabad", () => {
    const blr = new Map(
      getCityCategorySummary("Bengaluru").map((c) => [c.cuisine, c.dishCount])
    );
    assert.equal(blr.get("Biryani"), 0);
    assert.equal(blr.get("Healthy"), 0);
    assert.equal(blr.get("Seafood"), 0);
    assert.ok((blr.get("South Indian") ?? 0) > 0);

    const hyd = new Map(
      getCityCategorySummary("Hyderabad").map((c) => [c.cuisine, c.dishCount])
    );
    assert.ok((hyd.get("Biryani") ?? 0) > 0);
    assert.ok((hyd.get("Healthy") ?? 0) > 0);
    assert.ok((hyd.get("Seafood") ?? 0) > 0);
  });

  it("collapses redundant same-price (Regular) variants while keeping distinct sizes/prices", () => {
    const menu = getMenu("R001");
    assert.ok(menu);
    const idlis = menu.dishes.filter((d) =>
      d.name.toLowerCase().startsWith("idli sambar")
    );
    assert.equal(
      idlis.some((d) => d.name === "Idli Sambar (Regular)"),
      false,
      "Same-price Idli Sambar (Regular) should be collapsed"
    );
    assert.equal(
      idlis.some((d) => d.name === "Idli Sambar (Combo)"),
      true,
      "Distinct Combo size/price should be preserved"
    );

    const custom = collapseRedundantRegularVariants([
      {
        id: "D1",
        restaurant_id: "R1",
        name: "Dal Makhani",
        veg_type: "veg",
        jain_friendly: false,
        spice_level: 2,
        allergens: ["dairy"],
        price: 272,
        prep_minutes: 15,
        rating: 4.5,
      },
      {
        id: "D2",
        restaurant_id: "R1",
        name: "Dal Makhani (Regular)",
        veg_type: "veg",
        jain_friendly: false,
        spice_level: 2,
        allergens: ["dairy"],
        price: 272,
        prep_minutes: 15,
        rating: 4.5,
      },
      {
        id: "D3",
        restaurant_id: "R1",
        name: "Dal Makhani (Large)",
        veg_type: "veg",
        jain_friendly: false,
        spice_level: 2,
        allergens: ["dairy"],
        price: 340,
        prep_minutes: 18,
        rating: 4.6,
      },
    ]);
    assert.deepEqual(
      custom.map((d) => d.name),
      ["Dal Makhani", "Dal Makhani (Large)"]
    );
  });

  it("parses Indian currency amounts accurately without multiplying 1 lakh to 10 lakh", () => {
    assert.equal(parseIndianCurrencyAmount("₹1 lakh").amount, 100_000);
    assert.equal(parseIndianCurrencyAmount("10 lakh budget").amount, 1_000_000);
    assert.equal(parseIndianCurrencyAmount("10,000 worth of food").amount, 10_000);
    assert.equal(parseIndianCurrencyAmount("1,000 rs").amount, 1_000);
    assert.equal(parseIndianCurrencyAmount("5 hazaar ke andar").amount, 5_000);
    assert.equal(parseIndianCurrencyAmount("2 thousand").amount, 2_000);
    assert.equal(parseIndianCurrencyAmount("1 crore").amount, 10_000_000);
    const amb = parseIndianCurrencyAmount("1000 or 10000 rs");
    assert.equal(amb.ok, false);
    assert.equal(amb.ambiguous, true);
  });
});
