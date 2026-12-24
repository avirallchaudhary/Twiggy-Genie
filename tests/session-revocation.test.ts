import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import {
  getAuthenticatedUserFromToken,
  revokeSessionFromRequest,
  signToken,
  verifyToken,
} from "../lib/auth.ts";
import { createUser } from "../lib/store.ts";

describe("P0 persistent session revocation", () => {
  it("revokes Token A without invalidating Token B or other users, and rejects expired/tampered tokens", async () => {
    const u1 = await createUser({
      id: `u_rev1_${crypto.randomUUID()}`,
      email: `rev1_${crypto.randomUUID()}@example.com`,
      passwordHash: "hash",
      name: "User One",
      address: "MG Road",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
      budget: 500,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    });
    const u2 = await createUser({
      id: `u_rev2_${crypto.randomUUID()}`,
      email: `rev2_${crypto.randomUUID()}@example.com`,
      passwordHash: "hash",
      name: "User Two",
      address: "Banjara Hills",
      city: "Hyderabad",
      diet: "veg",
      allergens: [],
      budget: 500,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    });

    const tokenA = signToken(u1.id);
    const tokenB = signToken(u1.id);
    const tokenU2 = signToken(u2.id);

    const vA = verifyToken(tokenA);
    const vB = verifyToken(tokenB);
    assert.ok(vA && vB);
    assert.notEqual(vA.jti, vB.jti);

    assert.equal((await getAuthenticatedUserFromToken(tokenA))?.id, u1.id);
    assert.equal((await getAuthenticatedUserFromToken(tokenB))?.id, u1.id);
    assert.equal((await getAuthenticatedUserFromToken(tokenU2))?.id, u2.id);

    // Logout using Token A
    const logoutReq = new Request("http://localhost/api/auth/logout", {
      method: "POST",
      headers: { Cookie: `twiggy_session=${encodeURIComponent(tokenA)}` },
    });
    await revokeSessionFromRequest(logoutReq);
    // Repeated logout is idempotent
    await revokeSessionFromRequest(logoutReq);

    // Token A rejected, Token B and User 2 unaffected
    assert.equal(await getAuthenticatedUserFromToken(tokenA), null);
    assert.equal((await getAuthenticatedUserFromToken(tokenB))?.id, u1.id);
    assert.equal((await getAuthenticatedUserFromToken(tokenU2))?.id, u2.id);

    // Malformed / tampered / expired tokens rejected
    assert.equal(await getAuthenticatedUserFromToken("not-a-token"), null);
    const [p, s] = tokenB.split(".");
    const tampered = `${p}.${s.startsWith("a") ? "b" : "a"}${s.slice(1)}`;
    assert.equal(await getAuthenticatedUserFromToken(tampered), null);

    // Expired token
    const expiredPayload = Buffer.from(
      JSON.stringify({ sub: u1.id, jti: "jti_exp", iat: 1000, exp: 1001 })
    ).toString("base64url");
    assert.equal(verifyToken(`${expiredPayload}.${s}`), null);
  });

  it("fails closed on database errors during session verification and revocation", () => {
    const out = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
          import assert from 'node:assert/strict';
          import { signToken, getAuthenticatedUserFromToken, revokeSessionFromRequest } from './lib/auth.ts';
          const tok = signToken('u_db_fail');
          const user = await getAuthenticatedUserFromToken(tok);
          assert.equal(user, null);
          let threw = false;
          try {
            await revokeSessionFromRequest(new Request('http://localhost/api/auth/logout', {
              method: 'POST',
              headers: { Cookie: 'twiggy_session=' + encodeURIComponent(tok) }
            }));
          } catch {
            threw = true;
          }
          assert.equal(threw, true);
          console.log('DB_FAIL_CLOSED_OK');
        `,
      ],
      {
        env: {
          ...process.env,
          AUTH_SECRET: "test_secret_for_db_fail_closed",
          DATABASE_URL: "postgres://user:pass@127.0.0.1:1/nonexistent",
        },
        encoding: "utf-8",
      }
    );
    assert.match(out, /DB_FAIL_CLOSED_OK/);
  });
});
