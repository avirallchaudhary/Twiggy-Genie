import test from "node:test";
import assert from "node:assert/strict";
import { getAllDishes, getAllRestaurants } from "../lib/data.ts";
import { selectCityHeroDishes } from "../lib/hero-dishes.ts";

test("selectCityHeroDishes selects signature photo-matched dishes per city without Peanut Chikki or blocked items", () => {
  const restaurants = getAllRestaurants();
  const dishes = getAllDishes();
  const openByCity = (city: string) => {
    const restIds = new Set(
      restaurants.filter((r) => r.city === city && r.is_open).map((r) => r.id)
    );
    return dishes.filter((d) => restIds.has(d.restaurant_id));
  };

  const blr = selectCityHeroDishes("Bengaluru", openByCity("Bengaluru"));
  assert.ok(blr.some((d) => d.name.toLowerCase().includes("dosa")));
  assert.ok(!blr.some((d) => d.name.toLowerCase().includes("chikki")));

  const hyd = selectCityHeroDishes("Hyderabad", openByCity("Hyderabad"));
  assert.ok(hyd.some((d) => d.name.toLowerCase().includes("biryani")));

  const bom = selectCityHeroDishes("Mumbai", openByCity("Mumbai"));
  assert.ok(bom.some((d) => d.name.toLowerCase().includes("vada pav")));
  assert.ok(bom.some((d) => d.name.toLowerCase().includes("pav bhaji")));

  const del = selectCityHeroDishes("Delhi", openByCity("Delhi"));
  assert.ok(del.some((d) => d.name.toLowerCase().includes("chole bhature")));
  assert.ok(del.some((d) => d.name.toLowerCase().includes("butter chicken")));

  const maa = selectCityHeroDishes("Chennai", openByCity("Chennai"));
  assert.ok(maa.some((d) => d.name.toLowerCase().includes("dosa")));

  const blocked = selectCityHeroDishes("Bengaluru", [
    { id: "X1", name: "Masala Dosa", not_orderable: true },
    { id: "X2", name: "Peanut Chikki", not_orderable: false },
    { id: "X3", name: "Dal Makhani", not_orderable: false },
  ]);
  assert.deepEqual(
    blocked.map((d) => d.id),
    ["X3"]
  );
});
