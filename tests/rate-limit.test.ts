import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  checkRateLimitStatus,
  cleanupExpiredRateLimits,
  clearRateLimitKey,
  consumeRateLimit,
  getClientIp,
} from "../lib/rate-limit.ts";
import {
  createUser,
  findUserByVerificationToken,
  markEmailVerified,
  rotateVerificationToken,
} from "../lib/store.ts";

describe("rate-limit helpers", () => {
  it("enforces maxAttempts, resets after window, and cleans up expired keys", async () => {
    const key = `test:rl:${crypto.randomUUID()}`;
    const baseMs = 1_700_000_000_000;

    const r1 = await consumeRateLimit(key, 2, 60_000, baseMs);
    assert.equal(r1.allowed, true);
    assert.equal(r1.count, 1);

    const r2 = await consumeRateLimit(key, 2, 60_000, baseMs + 1000);
    assert.equal(r2.allowed, true);
    assert.equal(r2.count, 2);

    const statusBlocked = await checkRateLimitStatus(key, 2, baseMs + 2000);
    assert.equal(statusBlocked.allowed, false);
    assert.ok(statusBlocked.retryAfterSeconds >= 1);

    const r3 = await consumeRateLimit(key, 2, 60_000, baseMs + 2000);
    assert.equal(r3.allowed, false);

    // After window expires, counter resets
    const r4 = await consumeRateLimit(key, 2, 60_000, baseMs + 61_000);
    assert.equal(r4.allowed, true);
    assert.equal(r4.count, 1);

    const removed = await cleanupExpiredRateLimits(baseMs + 200_000);
    assert.ok(removed >= 1);

    await clearRateLimitKey(key);
  });

  it("ignores spoofed x-forwarded-for unless TRUST_PROXY or VERCEL is set", () => {
    const prevTrust = process.env.TRUST_PROXY;
    const prevVercel = process.env.VERCEL;
    delete process.env.TRUST_PROXY;
    delete process.env.VERCEL;

    const req = new Request("http://localhost:3000/api/auth/login", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    assert.equal(getClientIp(req), "direct");

    process.env.TRUST_PROXY = "true";
    assert.equal(getClientIp(req), "1.2.3.4");

    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  });
});

describe("verification token rotation", () => {
  it("rotates token for unverified user, invalidates old token, and skips verified users", async () => {
    const id = `usr_${crypto.randomUUID()}`;
    const email = `rot_${id}@example.invalid`;
    const oldToken = crypto.randomBytes(32).toString("hex");
    const newToken = crypto.randomBytes(32).toString("hex");

    await createUser({
      id,
      email,
      passwordHash: "hash",
      name: "Rotate Test",
      address: "",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
      budget: 500,
      emailVerified: false,
      verificationToken: oldToken,
      verificationExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      createdAt: new Date().toISOString(),
    });

    const rotated = await rotateVerificationToken(
      email,
      newToken,
      new Date(Date.now() + 3600_000).toISOString()
    );
    assert.ok(rotated);
    assert.equal(await findUserByVerificationToken(oldToken), null);
    assert.equal((await findUserByVerificationToken(newToken))?.id, id);

    // Nonexistent user returns null
    const missing = await rotateVerificationToken(
      "nonexistent@example.invalid",
      crypto.randomBytes(32).toString("hex"),
      new Date(Date.now() + 3600_000).toISOString()
    );
    assert.equal(missing, null);

    // Verified user returns null
    await markEmailVerified(id);
    const verifiedRotate = await rotateVerificationToken(
      email,
      crypto.randomBytes(32).toString("hex"),
      new Date(Date.now() + 3600_000).toISOString()
    );
    assert.equal(verifiedRotate, null);
  });
});
