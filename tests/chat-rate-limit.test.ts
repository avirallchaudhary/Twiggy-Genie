import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAT_RATE_LIMIT,
  checkChatRateLimit,
} from "../lib/chat-rate-limit.ts";

test("checkChatRateLimit allows requests below limit and blocks exceeding requests with 429", async () => {
  const userId = `u_chat_rl_${Date.now()}`;
  const baseNow = 1_700_000_000_000;

  for (let i = 1; i <= CHAT_RATE_LIMIT.maxAttempts; i++) {
    const res = await checkChatRateLimit(userId, baseNow + i * 100);
    assert.equal(res.ok, true, `attempt ${i} should be allowed`);
  }

  const blocked = await checkChatRateLimit(userId, baseNow + 3000);
  assert.equal(blocked.ok, false);
  if (!blocked.ok && blocked.status === 429) {
    assert.ok(blocked.retryAfterSeconds > 0);
    assert.match(blocked.error, /Too many chat messages/i);
  } else {
    assert.fail("Expected 429 rate-limit response");
  }

  // After window expires, requests are allowed again.
  const afterWindow = await checkChatRateLimit(
    userId,
    baseNow + CHAT_RATE_LIMIT.windowMs + 5000
  );
  assert.equal(afterWindow.ok, true);
});

test("checkChatRateLimit isolates quotas between normal users and demo users", async () => {
  const ts = Date.now();
  const userA = `u_iso_a_${ts}`;
  const userB = `u_iso_b_${ts}`;
  const demoUser = `demo_iso_${ts}`;
  const now = 1_700_000_100_000;

  for (let i = 0; i < CHAT_RATE_LIMIT.maxAttempts; i++) {
    const r = await checkChatRateLimit(userA, now);
    assert.equal(r.ok, true);
  }
  const blockedA = await checkChatRateLimit(userA, now);
  assert.equal(blockedA.ok, false);

  const okB = await checkChatRateLimit(userB, now);
  assert.equal(okB.ok, true);

  const okDemo = await checkChatRateLimit(demoUser, now);
  assert.equal(okDemo.ok, true);
});

test("checkChatRateLimit returns sanitized 503 when database is unavailable in production", async () => {
  const env = process.env as Record<string, string | undefined>;
  const prevNodeEnv = env.NODE_ENV;
  const prevDbUrl = env.DATABASE_URL;
  env.NODE_ENV = "production";
  delete env.DATABASE_URL;

  try {
    const res = await checkChatRateLimit("u_prod_fail_test");
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 503);
      assert.doesNotMatch(res.error, /DATABASE_URL|postgres|pg/i);
    }
  } finally {
    if (prevNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = prevNodeEnv;
    if (prevDbUrl !== undefined) env.DATABASE_URL = prevDbUrl;
  }
});
