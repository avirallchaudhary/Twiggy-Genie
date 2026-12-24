import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAuthenticatedUser, verifyToken } from "../lib/auth.ts";
import { addToCart, viewCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { handleEvalTokenRequest } from "../lib/eval-token.ts";
import { cancelOrder, placeOrder, previewOrder, trackOrder } from "../lib/orders.ts";
import { findUserById } from "../lib/store.ts";

async function evalTokenPost(request: Request): Promise<Response> {
  const result = await handleEvalTokenRequest(request);
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: {
      "Content-Type": "application/json",
      ...(result.headers ?? {}),
    },
  });
}

function makeEvalRequest(body: unknown, ip = "198.51.100.10"): Request {
  return new Request("http://localhost:3000/api/eval/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/eval/token public contract", () => {
  it("issues a valid token without any auth header and persists the profile", async () => {
    const res = await evalTokenPost(
      makeEvalRequest(
        {
          diet: "veg",
          allergens: ["Peanuts"],
          city: "Bengaluru",
          budget: 500,
        },
        "198.51.100.11"
      )
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(json), ["token"]);
    assert.equal(typeof json.token, "string");
    const token = json.token as string;
    assert.ok(token.length > 20);

    const verified = verifyToken(token);
    assert.ok(verified);
    const stored = await findUserById(verified.userId);
    assert.ok(stored);
    assert.equal(stored.diet, "veg");
    assert.deepEqual(stored.allergens, ["peanuts"]);
    assert.equal(stored.city, "Bengaluru");
    assert.equal(stored.address, "Bengaluru Centre");
    assert.equal(stored.budget, 500);
    assert.equal(stored.emailVerified, true);

    const authed = await getAuthenticatedUser(
      new Request("http://localhost:3000/mcp", {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    assert.ok(authed);
    assert.equal(authed.id, verified.userId);
  });

  it("supports all four diet values and defaults missing allergens to []", async () => {
    for (const diet of ["veg", "jain", "eggetarian", "nonveg"] as const) {
      const res = await evalTokenPost(
        makeEvalRequest({ diet, city: "Delhi", budget: 600 }, "198.51.100.12")
      );
      assert.equal(res.status, 200);
      const { token } = (await res.json()) as { token: string };
      const verified = verifyToken(token);
      assert.ok(verified);
      const stored = await findUserById(verified.userId);
      assert.equal(stored?.diet, diet);
      assert.deepEqual(stored?.allergens, []);
    }
  });

  it("rejects missing/invalid diet, budget, city, and malformed JSON", async () => {
    const cases: unknown[] = [
      { city: "Bengaluru", budget: 500 },
      { diet: "vegan", city: "Bengaluru", budget: 500 },
      { diet: "veg", city: "Bengaluru", budget: 0 },
      { diet: "veg", city: "Bengaluru", budget: -100 },
      { diet: "veg", city: "Bengaluru", budget: 250.5 },
      { diet: "veg", city: "Bengaluru", budget: 100001 },
      { diet: "veg", city: "", budget: 500 },
      { diet: "veg", city: "x".repeat(61), budget: 500 },
    ];

    for (const payload of cases) {
      const res = await evalTokenPost(makeEvalRequest(payload, "198.51.100.13"));
      assert.equal(res.status, 400);
    }

    const malformed = await evalTokenPost(
      makeEvalRequest("{bad-json", "198.51.100.13")
    );
    assert.equal(malformed.status, 400);
  });

  it("creates fresh isolated users and enforces confirmation on order placement", async () => {
    const resA = await evalTokenPost(
      makeEvalRequest(
        { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 1000 },
        "198.51.100.14"
      )
    );
    const resB = await evalTokenPost(
      makeEvalRequest(
        { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 1000 },
        "198.51.100.14"
      )
    );
    assert.equal(resA.status, 200);
    assert.equal(resB.status, 200);

    const { token: tokA } = (await resA.json()) as { token: string };
    const { token: tokB } = (await resB.json()) as { token: string };

    const userA = await getAuthenticatedUser(
      new Request("http://localhost:3000/mcp", {
        headers: { Authorization: `Bearer ${tokA}` },
      })
    );
    const userB = await getAuthenticatedUser(
      new Request("http://localhost:3000/mcp", {
        headers: { Authorization: `Bearer ${tokB}` },
      })
    );
    assert.ok(userA && userB);
    assert.notEqual(userA.id, userB.id);

    const openRest = getAllRestaurants().find((r) => r.is_open);
    assert.ok(openRest);
    const dish = getDishesByRestaurant(openRest.id)[0];
    assert.ok(dish);

    const added = await addToCart(userA, dish.id, 1);
    assert.equal(added.ok, true);

    const cartB = await viewCart(userB);
    assert.equal(cartB.cart?.items.length ?? 0, 0);

    const noConf = await placeOrder(userA, "");
    assert.equal(noConf.ok, false);

    const prev = await previewOrder(userA);
    assert.equal(prev.ok, true);
    assert.ok(prev.confirmationId);

    const placed = await placeOrder(userA, prev.confirmationId, true);
    assert.equal(placed.ok, true);
    assert.ok(placed.order);

    const crossTrack = await trackOrder(userB.id, placed.order.id);
    assert.equal(crossTrack.ok, false);

    const crossCancel = await cancelOrder(userB.id, placed.order.id);
    assert.equal(crossCancel.ok, false);
  });

  it("enforces per-IP rate limiting", async () => {
    const prevTrust = process.env.TRUST_PROXY;
    process.env.TRUST_PROXY = "true";
    try {
      const ip = `198.51.100.${Math.floor(100 + Math.random() * 100)}`;
      let limitedStatus = 0;
      for (let i = 0; i < 65; i++) {
        const res = await evalTokenPost(
          makeEvalRequest({ diet: "veg", city: "Bengaluru", budget: 500 }, ip)
        );
        if (res.status === 429) {
          limitedStatus = res.status;
          assert.ok(res.headers.get("Retry-After"));
          break;
        }
        assert.equal(res.status, 200);
      }
      assert.equal(limitedStatus, 429);
    } finally {
      if (prevTrust === undefined) delete process.env.TRUST_PROXY;
      else process.env.TRUST_PROXY = prevTrust;
    }
  });
});
