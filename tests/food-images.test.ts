import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getFoodImageSrc } from "../lib/food-images.ts";

describe("food image mapping priority", () => {
  it("maps a dessert served by a Biryani restaurant to desserts.jpg", () => {
    assert.equal(
      getFoodImageSrc("Rasmalai (Large)", "Biryani"),
      "/images/food/desserts.jpg"
    );
  });

  it("maps a Biryani dish at a North Indian restaurant to biryani.jpg", () => {
    assert.equal(
      getFoodImageSrc("Veg Dum Biryani", "North Indian"),
      "/images/food/biryani.jpg"
    );
  });

  it("maps a Chinese starter at a Chinese restaurant to chinese.jpg", () => {
    assert.equal(
      getFoodImageSrc("Veg Manchurian (Regular)", "Chinese"),
      "/images/food/chinese.jpg"
    );
  });

  it("falls back to restaurant cuisine or north-indian.jpg for unknown dishes", () => {
    assert.equal(
      getFoodImageSrc("Chef Special Mystery Item", "Seafood"),
      "/images/food/seafood.jpg"
    );
    assert.equal(
      getFoodImageSrc("Chef Special Mystery Item"),
      "/images/food/north-indian.jpg"
    );
  });

  it("matches case-insensitively", () => {
    assert.equal(
      getFoodImageSrc("MYSORE MASALA DOSA", "BIRYANI"),
      "/images/food/south-indian.jpg"
    );
  });
});
