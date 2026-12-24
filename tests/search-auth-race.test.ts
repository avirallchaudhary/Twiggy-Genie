import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addDishWithAuth } from "../components/search-auth.ts";
import type { UserProfile } from "../lib/types.ts";

const TEST_USER: UserProfile = {
  id: "usr_search_race",
  email: "race@example.invalid",
  name: "Race Tester",
  address: "MG Road",
  city: "Bengaluru",
  diet: "veg",
  allergens: [],
  budget: 500,
  emailVerified: true,
  createdAt: new Date().toISOString(),
};

describe("SearchClient addDishWithAuth race protection", () => {
  it("A: signed-in user with session still loading resolves session and adds dish once", async () => {
    let redirected = false;
    const addedIds: string[] = [];
    let authedUserId: string | null = null;

    await addDishWithAuth({
      dish: { id: "D0008" },
      user: null,
      loadingAuth: true,
      inFlightDishIds: new Set(),
      getDishId: (d) => d.id,
      resolveSession: async () => ({ ok: true, user: TEST_USER, cart: null }),
      onAuthenticated: (u) => {
        authedUserId = u.id;
      },
      onAdd: async (d) => {
        addedIds.push(d.id);
      },
      onRequireAuth: () => {
        redirected = true;
      },
      onSessionError: () => {
        assert.fail("Unexpected session error");
      },
    });

    assert.equal(redirected, false);
    assert.equal(authedUserId, TEST_USER.id);
    assert.deepEqual(addedIds, ["D0008"]);
  });

  it("B: signed-out user with session loading resolves null session and redirects", async () => {
    let redirected = false;
    let addCalled = false;

    await addDishWithAuth({
      dish: { id: "D0008" },
      user: null,
      loadingAuth: true,
      inFlightDishIds: new Set(),
      getDishId: (d) => d.id,
      resolveSession: async () => ({ ok: true, user: null, cart: null }),
      onAuthenticated: () => {
        assert.fail("Should not authenticate");
      },
      onAdd: async () => {
        addCalled = true;
      },
      onRequireAuth: () => {
        redirected = true;
      },
      onSessionError: () => {
        assert.fail("Unexpected session error");
      },
    });

    assert.equal(redirected, true);
    assert.equal(addCalled, false);
  });

  it("C: session request failure surfaces error without redirecting or adding", async () => {
    let redirected = false;
    let addCalled = false;
    let sessionErrorCalled = false;

    await addDishWithAuth({
      dish: { id: "D0008" },
      user: null,
      loadingAuth: true,
      inFlightDishIds: new Set(),
      getDishId: (d) => d.id,
      resolveSession: async () => ({ ok: false, user: null, cart: null }),
      onAuthenticated: () => {},
      onAdd: async () => {
        addCalled = true;
      },
      onRequireAuth: () => {
        redirected = true;
      },
      onSessionError: () => {
        sessionErrorCalled = true;
      },
    });

    assert.equal(sessionErrorCalled, true);
    assert.equal(redirected, false);
    assert.equal(addCalled, false);
  });

  it("D: rapid repeated ADD clicks on the same dish trigger only one cart request", async () => {
    const inFlight = new Set<string>();
    let addCount = 0;

    const opts = {
      dish: { id: "D0008" },
      user: TEST_USER,
      loadingAuth: false,
      inFlightDishIds: inFlight,
      getDishId: (d: { id: string }) => d.id,
      resolveSession: async () => ({ ok: true, user: TEST_USER, cart: null }),
      onAuthenticated: () => {},
      onAdd: async () => {
        addCount += 1;
        await new Promise((r) => setTimeout(r, 30));
      },
      onRequireAuth: () => {},
      onSessionError: () => {},
    };

    await Promise.all([
      addDishWithAuth(opts),
      addDishWithAuth(opts),
      addDishWithAuth(opts),
    ]);

    assert.equal(addCount, 1);
    assert.equal(inFlight.size, 0);
  });

  it("E: normal signed-in ADD flow adds dish without calling resolveSession", async () => {
    let sessionCalled = false;
    let added = 0;

    await addDishWithAuth({
      dish: { id: "D0008" },
      user: TEST_USER,
      loadingAuth: false,
      inFlightDishIds: new Set(),
      getDishId: (d) => d.id,
      resolveSession: async () => {
        sessionCalled = true;
        return { ok: true, user: TEST_USER, cart: null };
      },
      onAuthenticated: () => {},
      onAdd: async () => {
        added += 1;
      },
      onRequireAuth: () => {},
      onSessionError: () => {},
    });

    assert.equal(sessionCalled, false);
    assert.equal(added, 1);
  });
});
