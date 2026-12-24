import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseConversationAllergens } from "../lib/agent.ts";
import { isSupportedCity, normalizeSupportedCity } from "../lib/cities.ts";
import { getFoodImageSrc } from "../lib/food-images.ts";
import { executeCoreTool } from "../lib/tools.ts";
import type { UserProfile } from "../lib/types.ts";

const TEST_USER: UserProfile = {
  id: "u_test_p0p6",
  email: "test@example.com",
  name: "Test User",
  address: "MG Road",
  city: "Bengaluru",
  diet: "veg",
  allergens: [],
  budget: 500,
  emailVerified: true,
  createdAt: new Date().toISOString(),
};

describe("P0-P6 regression checks", () => {
  it("extracts peanut and other allergies from English and Hinglish conversation messages", () => {
    assert.deepEqual(
      parseConversationAllergens(["Peanut allergy hai."]),
      ["peanut"]
    );
    assert.deepEqual(
      parseConversationAllergens(["I am allergic to peanuts."]),
      ["peanut"]
    );
    assert.deepEqual(
      parseConversationAllergens(["Moongfali se severe allergy hai."]),
      ["peanut"]
    );
    assert.deepEqual(
      parseConversationAllergens(["I don't have a peanut allergy."]),
      []
    );
    assert.deepEqual(
      parseConversationAllergens(["My friend has a peanut allergy."]),
      []
    );
    assert.deepEqual(
      parseConversationAllergens(["No peanuts please", "allergic to dairy"]),
      ["peanut", "dairy"]
    );
  });

  it("maps Crab Masala/Curry to null neutral fallback instead of unrelated photos", () => {
    assert.equal(getFoodImageSrc("Crab Masala", "Seafood"), null);
    assert.equal(getFoodImageSrc("Crab Curry", "Seafood"), null);
  });

  it("normalizes supported city aliases and rejects unsupported cities like Atlantis", async () => {
    assert.equal(normalizeSupportedCity("Bangalore"), "Bengaluru");
    assert.equal(normalizeSupportedCity("bombay"), "Mumbai");
    assert.equal(normalizeSupportedCity("Atlantis"), null);
    assert.equal(isSupportedCity("Atlantis"), false);

    const res = await executeCoreTool(TEST_USER, "search_restaurants", {
      city: "Atlantis",
    });
    assert.equal(res.ok, false);
    assert.match(String(res.data.error), /not supported/i);
  });
});
