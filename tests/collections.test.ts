import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CURATED_COLLECTIONS,
  getCollectionById,
  buildCollectionHref,
} from "../lib/collections.ts";

describe("curated collections", () => {
  it("builds light-healthy href without a silent maxPrice=300 filter", () => {
    const lightHealthy = getCollectionById("light-healthy");
    assert.ok(lightHealthy, "Expected light-healthy collection");

    const href = buildCollectionHref(lightHealthy, "Bengaluru");
    const url = new URL(href, "http://localhost:3000");

    assert.equal(url.pathname, "/search");
    assert.equal(url.searchParams.get("collection"), "light-healthy");
    assert.equal(url.searchParams.get("city"), "Bengaluru");
    assert.equal(url.searchParams.get("cuisine"), "Healthy");
    assert.equal(url.searchParams.get("vegType"), "veg");
    assert.equal(url.searchParams.get("maxPrice"), null);
  });

  it("exposes all expected curated collections", () => {
    assert.equal(CURATED_COLLECTIONS.length, 3);
    assert.deepEqual(
      CURATED_COLLECTIONS.map((c) => c.id),
      ["best-biryani", "light-healthy", "sweet-tooth"]
    );
  });
});
