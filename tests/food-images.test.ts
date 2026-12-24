import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getFoodImageSrc } from "../lib/food-images.ts";

describe("food image mapping priority", () => {
  it("uses neutral fallback (null) for Rasmalai, Brownie, and Kathi Roll, and maps street food dishes to street-food.jpg", () => {
    assert.equal(getFoodImageSrc("Rasmalai (Large)", "Biryani"), null);
    assert.equal(getFoodImageSrc("Chocolate Brownie", "Desserts"), null);
    assert.equal(getFoodImageSrc("Chicken Kathi Roll", "Street Food"), null);
    assert.equal(
      getFoodImageSrc("Pav Bhaji", "Street Food"),
      "/images/food/street-food.jpg"
    );
    assert.equal(
      getFoodImageSrc("Vada Pav", "Street Food"),
      "/images/food/street-food.jpg"
    );
    assert.equal(
      getFoodImageSrc("Dabeli", "Street Food"),
      "/images/food/street-food.jpg"
    );
    assert.equal(
      getFoodImageSrc("Bhel Puri", "Street Food"),
      "/images/food/street-food.jpg"
    );
    assert.equal(
      getFoodImageSrc("Pani Puri", "Street Food"),
      "/images/food/street-food.jpg"
    );
  });

  it("maps Gulab Jamun to desserts.jpg and Biryani to biryani.jpg", () => {
    assert.equal(
      getFoodImageSrc("Gulab Jamun", "Desserts"),
      "/images/food/desserts.jpg"
    );
    assert.equal(
      getFoodImageSrc("Veg Dum Biryani", "North Indian"),
      "/images/food/biryani.jpg"
    );
  });

  it("maps Chinese starter to chinese.jpg and falls back to restaurant cuisine when appropriate", () => {
    assert.equal(
      getFoodImageSrc("Veg Manchurian (Regular)", "Chinese"),
      "/images/food/chinese.jpg"
    );
    assert.equal(
      getFoodImageSrc("Chef Special Mystery Item", "Seafood"),
      "/images/food/seafood.jpg"
    );
    assert.equal(
      getFoodImageSrc("Chef Special Mystery Item", "UnknownCuisine"),
      null
    );
  });
});
