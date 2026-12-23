import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { addToCart } from "../lib/cart.ts";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import { getCanonicalAppOrigin } from "../lib/email.ts";
import { placeOrder, previewOrder } from "../lib/orders.ts";
import {
  buildPgSslConfig,
  createUser,
  getCart,
  getOrder,
  placeOrderTransaction,
} from "../lib/store.ts";
import type { Order, UserProfile } from "../lib/types.ts";

describe("PostgreSQL TLS configuration", () => {
  it("disables SSL only for localhost and enforces rejectUnauthorized: true remotely", () => {
    const prevCa = process.env.PG_CA_CERT;
    delete process.env.PG_CA_CERT;

    assert.equal(
      buildPgSslConfig("postgresql://postgres:pw@localhost:5432/db"),
      undefined
    );
    assert.deepEqual(
      buildPgSslConfig("postgresql://postgres:pw@db.example.supabase.co:5432/postgres"),
      { rejectUnauthorized: true }
    );

    process.env.PG_CA_CERT = "-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----";
    const withCa = buildPgSslConfig(
      "postgresql://postgres:pw@db.example.supabase.co:5432/postgres"
    );
    assert.equal(withCa?.rejectUnauthorized, true);
    assert.ok(withCa?.ca?.includes("\nABC\n"));

    if (prevCa === undefined) delete process.env.PG_CA_CERT;
    else process.env.PG_CA_CERT = prevCa;
  });
});

describe("Canonical email origin resolution", () => {
  it("uses NEXT_PUBLIC_APP_URL and enforces HTTPS in production", () => {
    const prevUrl = process.env.NEXT_PUBLIC_APP_URL;

    process.env.NEXT_PUBLIC_APP_URL = "https://twiggy.example.com/some-path";
    assert.equal(
      getCanonicalAppOrigin("https://evil.example.com/api/auth/signup", "production"),
      "https://twiggy.example.com"
    );

    process.env.NEXT_PUBLIC_APP_URL = "http://twiggy.example.com";
    assert.throws(() =>
      getCanonicalAppOrigin("http://localhost:3000/api/auth/signup", "production")
    );

    delete process.env.NEXT_PUBLIC_APP_URL;
    assert.throws(() =>
      getCanonicalAppOrigin("https://twiggy.example.com/api/auth/signup", "production")
    );
    assert.equal(
      getCanonicalAppOrigin("http://localhost:3000/api/auth/signup", "development"),
      "http://localhost:3000"
    );

    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevUrl;
  });
});

describe("Atomic and concurrent order placement", () => {
  it("rolls back order placement when confirmation is invalid and prevents concurrent duplicates", async () => {
    const user: UserProfile = {
      id: `usr_${crypto.randomUUID()}`,
      email: `atomic_${Date.now()}@example.invalid`,
      name: "Atomic User",
      address: "100 Main Road",
      city: "Bengaluru",
      diet: "nonveg",
      allergens: [],
      budget: 5000,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };
    await createUser({ ...user, passwordHash: "hash" });

    const openRest = getAllRestaurants().find((r) => r.is_open);
    assert.ok(openRest);
    const dish = getDishesByRestaurant(openRest.id)[0];
    assert.ok(dish);

    await addToCart(user, dish.id, 1);

    // Invalid confirmation must not create order or clear cart
    const badOrder: Order = {
      id: `ord_${crypto.randomUUID()}`,
      userId: user.id,
      restaurantId: openRest.id,
      restaurantName: openRest.name,
      items: [{ dishId: dish.id, dishName: dish.name, price: dish.price, quantity: 1 }],
      totalAmount: dish.price,
      status: "PLACED",
      placedAt: new Date().toISOString(),
      cancelledAt: null,
    };
    const committedBad = await placeOrderTransaction(badOrder, "conf_nonexistent");
    assert.equal(committedBad, false);
    assert.equal(await getOrder(badOrder.id, user.id), null);
    assert.equal((await getCart(user.id)).items.length, 1);

    // Concurrent placeOrder with the same confirmationId: exactly one succeeds
    const prev = await previewOrder(user);
    assert.equal(prev.ok, true);
    assert.ok(prev.confirmationId);

    const [p1, p2] = await Promise.all([
      placeOrder(user, prev.confirmationId),
      placeOrder(user, prev.confirmationId),
    ]);
    const successes = [p1, p2].filter((r) => r.ok);
    const failures = [p1, p2].filter((r) => !r.ok);
    assert.equal(successes.length, 1);
    assert.equal(failures.length, 1);
  });
});


import { getSafeRedirectPath } from "../lib/url.ts";

describe("Safe login redirect validation", () => {
  it("allows internal paths with optional query params and rejects unsafe URLs", () => {
    assert.equal(getSafeRedirectPath("/orders"), "/orders");
    assert.equal(
      getSafeRedirectPath("/search?city=Bengaluru&maxPrice=200"),
      "/search?city=Bengaluru&maxPrice=200"
    );

    assert.equal(getSafeRedirectPath("https://evil.example"), "/account");
    assert.equal(getSafeRedirectPath("http://evil.example/login"), "/account");
    assert.equal(getSafeRedirectPath("//evil.example"), "/account");
    assert.equal(getSafeRedirectPath("/\\evil.example"), "/account");
    assert.equal(getSafeRedirectPath("\\\\evil.example"), "/account");
    assert.equal(getSafeRedirectPath(""), "/account");
    assert.equal(getSafeRedirectPath(null), "/account");
    assert.equal(getSafeRedirectPath(undefined), "/account");
  });
});
