import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAdminUser, verifyToken } from "../lib/auth.ts";
import { addToCart, viewCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { handleDemoAuthRequest, isDemoAuthEnabled } from "../lib/demo-auth.ts";
import { cancelOrder, placeOrder, previewOrder, trackOrder } from "../lib/orders.ts";
import type { UserProfile } from "../lib/types.ts";

function makeDemoReq(ip: string, token?: string): Request {
  const headers: Record<string, string> = { "x-real-ip": ip };
  if (token) {
    headers.cookie = `twiggy_session=${encodeURIComponent(token)}`;
  }
  return new Request("http://localhost:3000/api/auth/demo", {
    method: "POST",
    headers,
  });
}

describe("demo authentication security", () => {
  it("is disabled by default in production and enabled only when ENABLE_DEMO_AUTH=true", () => {
    assert.equal(isDemoAuthEnabled("production", undefined), false);
    assert.equal(isDemoAuthEnabled("production", "false"), false);
    assert.equal(isDemoAuthEnabled("production", "true"), true);
    assert.equal(isDemoAuthEnabled("development", undefined), true);
    assert.equal(isDemoAuthEnabled("development", "false"), false);
  });

  it("blocks demo login with 403 when disabled via ENABLE_DEMO_AUTH=false", async () => {
    const prev = process.env.ENABLE_DEMO_AUTH;
    process.env.ENABLE_DEMO_AUTH = "false";
    try {
      const res = await handleDemoAuthRequest(makeDemoReq("198.51.100.201"));
      assert.equal(res.status, 403);
      assert.equal(res.cookieToken, undefined);
    } finally {
      if (prev === undefined) delete process.env.ENABLE_DEMO_AUTH;
      else process.env.ENABLE_DEMO_AUTH = prev;
    }
  });

  it("reuses active @demo.local session, enforces non-admin isolation, and rate-limits new sessions", async () => {
    const prevFlag = process.env.ENABLE_DEMO_AUTH;
    const prevTrust = process.env.TRUST_PROXY;
    process.env.ENABLE_DEMO_AUTH = "true";
    process.env.TRUST_PROXY = "true";

    try {
      const ip = `198.51.100.${Math.floor(150 + Math.random() * 50)}`;
      const first = await handleDemoAuthRequest(makeDemoReq(ip));
      assert.equal(first.status, 200);
      assert.ok("user" in first.body && first.cookieToken);
      const user1 = first.body.user as UserProfile;
      assert.ok(user1.email.endsWith("@demo.local"));
      assert.equal(isAdminUser(user1), false);
      assert.equal(verifyToken(first.cookieToken)?.userId, user1.id);

      // Reusing existing session cookie must not create a new user
      const reused = await handleDemoAuthRequest(
        makeDemoReq(ip, first.cookieToken)
      );
      assert.equal(reused.status, 200);
      assert.ok("user" in reused.body);
      assert.equal(reused.body.user.id, user1.id);

      // Second independent demo user cannot see user1's cart or order
      const second = await handleDemoAuthRequest(makeDemoReq(ip));
      assert.equal(second.status, 200);
      assert.ok("user" in second.body);
      const user2 = second.body.user;
      assert.notEqual(user2.id, user1.id);

      const openRest = getAllRestaurants().find((r) => r.is_open);
      assert.ok(openRest);
      const vegDish = getDishesByRestaurant(openRest.id).find(
        (d) => d.veg_type === "veg"
      );
      assert.ok(vegDish);

      await addToCart(user1, vegDish.id, 1);
      assert.equal((await viewCart(user2)).cart?.items.length ?? 0, 0);

      const prev = await previewOrder(user1);
      assert.ok(prev.confirmationId);
      const placed = await placeOrder(user1, prev.confirmationId, true);
      assert.ok(placed.order);

      assert.equal((await trackOrder(user2.id, placed.order.id)).ok, false);
      assert.equal((await cancelOrder(user2.id, placed.order.id)).ok, false);

      // Exceed 10 requests/15m IP rate limit
      let got429 = false;
      for (let i = 0; i < 12; i++) {
        const r = await handleDemoAuthRequest(makeDemoReq(ip));
        if (r.status === 429) {
          got429 = true;
          assert.ok(r.headers?.["Retry-After"]);
          break;
        }
      }
      assert.equal(got429, true);
    } finally {
      if (prevFlag === undefined) delete process.env.ENABLE_DEMO_AUTH;
      else process.env.ENABLE_DEMO_AUTH = prevFlag;
      if (prevTrust === undefined) delete process.env.TRUST_PROXY;
      else process.env.TRUST_PROXY = prevTrust;
    }
  });
});
