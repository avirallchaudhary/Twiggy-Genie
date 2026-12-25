import test from "node:test";
import assert from "node:assert/strict";
import { handleDemoAuthRequest } from "../lib/demo-auth.ts";
import { buildSessionPayload } from "../lib/session-handler.ts";

function withEnv(
  overrides: { NODE_ENV?: string; ENABLE_DEMO_AUTH?: string | undefined },
  fn: () => Promise<void>
): Promise<void> {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevDemoFlag = process.env.ENABLE_DEMO_AUTH;
  const env = process.env as Record<string, string | undefined>;
  if (overrides.NODE_ENV !== undefined) env.NODE_ENV = overrides.NODE_ENV;
  if (overrides.ENABLE_DEMO_AUTH === undefined) {
    delete env.ENABLE_DEMO_AUTH;
  } else {
    env.ENABLE_DEMO_AUTH = overrides.ENABLE_DEMO_AUTH;
  }
  return fn().finally(() => {
    if (prevNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = prevNodeEnv;
    if (prevDemoFlag === undefined) delete env.ENABLE_DEMO_AUTH;
    else env.ENABLE_DEMO_AUTH = prevDemoFlag;
  });
}

test("buildSessionPayload reports demoEnabled false in production when flag is unset", async () => {
  await withEnv({ NODE_ENV: "production", ENABLE_DEMO_AUTH: undefined }, async () => {
    const req = new Request("http://localhost:3000/api/session");
    const body = await buildSessionPayload(req);
    assert.equal(body.user, null);
    assert.equal(body.cart, null);
    assert.equal(body.demoEnabled, false);
  });
});

test("buildSessionPayload reports demoEnabled true when ENABLE_DEMO_AUTH=true", async () => {
  await withEnv({ NODE_ENV: "production", ENABLE_DEMO_AUTH: "true" }, async () => {
    const req = new Request("http://localhost:3000/api/session");
    const body = await buildSessionPayload(req);
    assert.equal(body.user, null);
    assert.equal(body.cart, null);
    assert.equal(body.demoEnabled, true);
  });
});

test("buildSessionPayload returns authenticated demo user and demoEnabled true", async () => {
  await withEnv({ NODE_ENV: "test", ENABLE_DEMO_AUTH: "true" }, async () => {
    const demoReq = new Request("http://localhost:3000/api/auth/demo", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.42" },
    });
    const demoRes = await handleDemoAuthRequest(demoReq);
    assert.equal(demoRes.status, 200);
    assert.ok(demoRes.cookieToken, "demo login should return cookieToken");

    const sessionReq = new Request("http://localhost:3000/api/session", {
      headers: { cookie: `twiggy_session=${demoRes.cookieToken}` },
    });
    const body = await buildSessionPayload(sessionReq);
    assert.equal(body.demoEnabled, true);
    assert.ok(body.user?.email.endsWith("@demo.local"));
    assert.ok(body.cart);
  });
});
