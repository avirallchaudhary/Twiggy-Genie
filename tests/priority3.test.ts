import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { getFoodImageSrc } from "../lib/food-images.ts";
import { getMenu, searchDishes } from "../lib/search.ts";

describe("Priority 3 duplicates, images, and variant prices", () => {
  it("deduplicates same base dish within a restaurant in search results while preserving restaurant and menu size variants", () => {
    const results = searchDishes({ city: "Bengaluru", query: "mysore masala dosa" });
    assert.ok(results.length > 0);
    const byRest = new Map<string, number>();
    for (const d of results) {
      byRest.set(d.restaurant_id, (byRest.get(d.restaurant_id) ?? 0) + 1);
    }
    for (const [restId, count] of byRest.entries()) {
      assert.equal(count, 1, `Expected 1 Mysore Masala Dosa per restaurant in search, got ${count} for ${restId}`);
    }

    // Menu still preserves distinct size variants
    const menu = getMenu("R001");
    assert.ok(menu);
    const mysoreMenu = menu.dishes.filter((d) =>
      d.name.toLowerCase().includes("mysore masala dosa")
    );
    assert.ok(mysoreMenu.length >= 2);
  });

  it("maps Rasmalai to safe fallback instead of Gulab Jamun photo", () => {
    const gulabImg = getFoodImageSrc("Gulab Jamun", "Desserts");
    const rasmalaiImg = getFoodImageSrc("Rasmalai", "Desserts");
    assert.equal(gulabImg, "/images/food/desserts.jpg");
    assert.notEqual(rasmalaiImg, "/images/food/desserts.jpg");
    assert.equal(rasmalaiImg, null);
  });

  it("ensures Regular variant never costs more than Large across all restaurants", () => {
    for (const r of getAllRestaurants()) {
      const dishes = getDishesByRestaurant(r.id);
      const byBase = new Map<string, Array<{ variant: string; price: number }>>();
      for (const d of dishes) {
        const m = d.name.match(/^(.*?)(?:\s*\((Regular|Large|Combo|Special)\))?$/i);
        const base = (m?.[1] || d.name).trim().toLowerCase();
        const variant = (m?.[2] || "base").toLowerCase();
        if (!byBase.has(base)) byBase.set(base, []);
        byBase.get(base)!.push({ variant, price: d.price });
      }
      for (const [base, items] of byBase.entries()) {
        const regs = items.filter((i) => i.variant === "regular" || i.variant === "base");
        const larges = items.filter((i) => i.variant === "large");
        if (regs.length > 0 && larges.length > 0) {
          const maxReg = Math.max(...regs.map((i) => i.price));
          const minLarge = Math.min(...larges.map((i) => i.price));
          assert.ok(
            maxReg <= minLarge,
            `${r.id} ${base}: Regular (${maxReg}) > Large (${minLarge})`
          );
        }
      }
    }
  });
});
