import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { getAllRestaurants, getDishesByRestaurant } from "../lib/data.ts";
import {
  addGroupItem,
  createGroupOrder,
  joinGroupOrder,
  placeGroupOrder,
  previewGroupOrder,
  revokeGroupOrder,
  updateGroupItemQuantity,
} from "../lib/group-orders.ts";
import { createUser } from "../lib/store.ts";
import type { UserProfile } from "../lib/types.ts";

async function makeUser(overrides: Partial<UserProfile> = {}): Promise<UserProfile> {
  const id = `usr_grp_${crypto.randomUUID()}`;
  const u: UserProfile = {
    id,
    email: `${id}@test.local`,
    name: "Host User",
    address: "MG Road",
    city: "Bengaluru",
    diet: "veg",
    allergens: [],
    budget: 3000,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  await createUser({ ...u, passwordHash: "hash" });
  return u;
}

describe("group ordering security and flow", () => {
  it("enforces individual participant diet/allergen rules, item ownership, host-only checkout, and expiry/revocation", async () => {
    const host = await makeUser({ diet: "nonveg", allergens: [] });
    const otherUser = await makeUser({ diet: "veg", allergens: [] });

    // Find an open restaurant with both veg and nonveg or peanut dishes
    const openRest = getAllRestaurants().find((r) => {
      if (!r.is_open) return false;
      const ds = getDishesByRestaurant(r.id);
      return (
        ds.some((d) => d.veg_type === "veg" && d.allergens.length === 0) &&
        ds.some((d) => d.allergens.includes("peanut"))
      );
    });
    assert.ok(openRest);
    const dishes = getDishesByRestaurant(openRest.id);
    const safeVegDish = dishes.find(
      (d) => d.veg_type === "veg" && d.allergens.length === 0
    )!;
    const peanutDish = dishes.find((d) => d.allergens.includes("peanut"))!;

    const created = await createGroupOrder(host, openRest.id);
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const p1 = await joinGroupOrder(created.shareToken, {
      name: "Alice",
      diet: "veg",
      allergens: ["peanuts"],
    });
    assert.equal(p1.ok, true);
    const p2 = await joinGroupOrder(created.shareToken, {
      name: "Bob",
      diet: "nonveg",
      allergens: [],
    });
    assert.equal(p2.ok, true);
    if (!p1.ok || !p2.ok) return;

    // Alice (peanuts allergy) is blocked from peanutDish even though host has no allergies
    const blocked = await addGroupItem(
      created.shareToken,
      p1.participant.id,
      peanutDish.id,
      1
    );
    assert.equal(blocked.ok, false);

    // Alice adds safeVegDish; Bob adds peanutDish
    const aAdd = await addGroupItem(
      created.shareToken,
      p1.participant.id,
      safeVegDish.id,
      1
    );
    assert.equal(aAdd.ok, true);
    const bAdd = await addGroupItem(
      created.shareToken,
      p2.participant.id,
      peanutDish.id,
      1
    );
    assert.equal(bAdd.ok, true);
    if (!bAdd.ok) return;

    // Bob cannot modify Alice's item
    const aliceItem = bAdd.group.items.find(
      (i) => i.participantId === p1.participant.id
    )!;
    const hijack = await updateGroupItemQuantity(
      created.shareToken,
      p2.participant.id,
      aliceItem.id,
      5
    );
    assert.equal(hijack.ok, false);

    // Non-host user cannot preview or place the group order
    const nonHostPreview = await previewGroupOrder(created.shareToken, otherUser);
    assert.equal(nonHostPreview.ok, false);

    // Host previews & places the group order
    const hostPreview = await previewGroupOrder(created.shareToken, host);
    assert.equal(hostPreview.ok, true);
    if (!hostPreview.ok) return;

    const placed = await placeGroupOrder(
      created.shareToken,
      host,
      hostPreview.confirmationId,
      true
    );
    assert.equal(placed.ok, true);
    if (placed.ok) {
      assert.equal(placed.order.status, "PLACED");
    }

    // Expired link fails
    const expired = await createGroupOrder(
      host,
      openRest.id,
      new Date(Date.now() - 60_000).toISOString()
    );
    assert.equal(expired.ok, true);
    if (expired.ok) {
      const joinExp = await joinGroupOrder(expired.shareToken, {
        name: "Late",
        diet: "veg",
        allergens: [],
      });
      assert.equal(joinExp.ok, false);
    }

    // Revoked link fails
    const rev = await createGroupOrder(host, openRest.id);
    assert.equal(rev.ok, true);
    if (rev.ok) {
      await revokeGroupOrder(rev.shareToken, host);
      const joinRev = await joinGroupOrder(rev.shareToken, {
        name: "Rev",
        diet: "veg",
        allergens: [],
      });
      assert.equal(joinRev.ok, false);
    }
  });
});
