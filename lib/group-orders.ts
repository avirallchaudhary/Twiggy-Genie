import crypto from "node:crypto";
import type { Pool } from "pg";
import { MAX_CART_ITEM_QUANTITY } from "./cart.ts";
import { getDishById, getRestaurantById } from "./data.ts";
import { checkBudget, checkDishAllowed, normalizeAllergen } from "./guardrails.ts";
import {
  getConfirmation,
  getPool,
  placeOrderTransaction,
  saveConfirmation,
} from "./store.ts";
import type { DietType, Order, UserProfile } from "./types.ts";

export interface GroupParticipant {
  id: string;
  groupId: string;
  userId?: string;
  name: string;
  diet: DietType;
  allergens: string[];
  createdAt: string;
}

export interface GroupItem {
  id: string;
  groupId: string;
  participantId: string;
  participantName: string;
  dishId: string;
  dishName: string;
  price: number;
  quantity: number;
}

export interface GroupOrderRecord {
  id: string;
  shareTokenHash: string;
  hostUserId: string;
  restaurantId: string;
  restaurantName: string;
  status: "OPEN" | "PLACED" | "REVOKED";
  placedOrderId?: string | null;
  expiresAt: string;
  createdAt: string;
  participants: GroupParticipant[];
  items: GroupItem[];
}

const GROUP_TTL_MS = 2 * 60 * 60 * 1000;
const CONFIRMATION_TTL_MS = 10 * 60 * 1000;

const globalForGroup = globalThis as typeof globalThis & {
  __twiggyGroupOrders?: Map<string, GroupOrderRecord>;
  __twiggyGroupTablesReady?: boolean;
};

function getMemGroups(): Map<string, GroupOrderRecord> {
  if (!globalForGroup.__twiggyGroupOrders) {
    globalForGroup.__twiggyGroupOrders = new Map();
  }
  return globalForGroup.__twiggyGroupOrders;
}

function hashShareToken(token: string): string {
  return crypto.createHash("sha256").update(token.trim()).digest("hex");
}

async function ensureGroupTables(pool: Pool): Promise<void> {
  if (globalForGroup.__twiggyGroupTablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS group_orders (
      id TEXT PRIMARY KEY,
      share_token_hash TEXT UNIQUE NOT NULL,
      host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      restaurant_id TEXT NOT NULL,
      restaurant_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PLACED', 'REVOKED')),
      placed_order_id TEXT,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS group_participants (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
      user_id TEXT,
      name TEXT NOT NULL,
      diet TEXT NOT NULL DEFAULT 'veg' CHECK (diet IN ('veg', 'jain', 'eggetarian', 'nonveg')),
      allergens TEXT[] NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS group_items (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
      participant_id TEXT NOT NULL REFERENCES group_participants(id) ON DELETE CASCADE,
      dish_id TEXT NOT NULL,
      dish_name TEXT NOT NULL,
      price INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0)
    );
  `);
  globalForGroup.__twiggyGroupTablesReady = true;
}

async function loadGroupByToken(
  shareToken: string
): Promise<GroupOrderRecord | null> {
  const tokenHash = hashShareToken(shareToken);
  const pool = getPool();
  if (!pool) {
    for (const g of getMemGroups().values()) {
      if (g.shareTokenHash === tokenHash) return g;
    }
    return null;
  }

  await ensureGroupTables(pool);
  const gRes = await pool.query(
    `SELECT * FROM group_orders WHERE share_token_hash = $1 LIMIT 1`,
    [tokenHash]
  );
  if (gRes.rows.length === 0) return null;
  const gRow = gRes.rows[0] as Record<string, unknown>;
  const groupId = String(gRow.id);

  const pRes = await pool.query(
    `SELECT * FROM group_participants WHERE group_id = $1 ORDER BY created_at ASC`,
    [groupId]
  );
  const iRes = await pool.query(
    `SELECT gi.*, gp.name AS participant_name
     FROM group_items gi
     JOIN group_participants gp ON gp.id = gi.participant_id
     WHERE gi.group_id = $1`,
    [groupId]
  );

  return {
    id: groupId,
    shareTokenHash: String(gRow.share_token_hash),
    hostUserId: String(gRow.host_user_id),
    restaurantId: String(gRow.restaurant_id),
    restaurantName: String(gRow.restaurant_name),
    status: String(gRow.status) as GroupOrderRecord["status"],
    placedOrderId: gRow.placed_order_id ? String(gRow.placed_order_id) : null,
    expiresAt: new Date(String(gRow.expires_at)).toISOString(),
    createdAt: new Date(String(gRow.created_at)).toISOString(),
    participants: pRes.rows.map((r: Record<string, unknown>) => ({
      id: String(r.id),
      groupId: String(r.group_id),
      userId: r.user_id ? String(r.user_id) : undefined,
      name: String(r.name),
      diet: String(r.diet) as DietType,
      allergens: Array.isArray(r.allergens) ? r.allergens.map(String) : [],
      createdAt: new Date(String(r.created_at)).toISOString(),
    })),
    items: iRes.rows.map((r: Record<string, unknown>) => ({
      id: String(r.id),
      groupId: String(r.group_id),
      participantId: String(r.participant_id),
      participantName: String(r.participant_name),
      dishId: String(r.dish_id),
      dishName: String(r.dish_name),
      price: Number(r.price),
      quantity: Number(r.quantity),
    })),
  };
}

function validateOpenGroup(
  group: GroupOrderRecord | null,
  nowMs = Date.now()
): { ok: true; group: GroupOrderRecord } | { ok: false; error: string } {
  if (!group) return { ok: false, error: "Group order link not found." };
  if (group.status === "REVOKED") {
    return { ok: false, error: "This group order link has been revoked." };
  }
  if (group.status === "PLACED") {
    return { ok: false, error: "This group order has already been placed." };
  }
  if (nowMs > Date.parse(group.expiresAt)) {
    return { ok: false, error: "This group order link has expired." };
  }
  return { ok: true, group };
}

export async function createGroupOrder(
  host: UserProfile,
  restaurantId: string,
  expiresAtIso?: string
): Promise<
  | { ok: true; shareToken: string; group: GroupOrderRecord; hostParticipantId: string }
  | { ok: false; error: string }
> {
  const restaurant = getRestaurantById(restaurantId);
  if (!restaurant) {
    return { ok: false, error: `Restaurant ${restaurantId} not found.` };
  }
  if (!restaurant.is_open) {
    return {
      ok: false,
      error: `${restaurant.name} is currently closed.`,
    };
  }

  const shareToken = crypto.randomBytes(24).toString("base64url");
  const shareTokenHash = hashShareToken(shareToken);
  const groupId = `grp_${crypto.randomUUID()}`;
  const hostPartId = `part_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const expiresAt =
    expiresAtIso ?? new Date(Date.now() + GROUP_TTL_MS).toISOString();

  const hostParticipant: GroupParticipant = {
    id: hostPartId,
    groupId,
    userId: host.id,
    name: host.name || "Host",
    diet: host.diet,
    allergens: host.allergens.map(normalizeAllergen).filter(Boolean),
    createdAt: now,
  };

  const group: GroupOrderRecord = {
    id: groupId,
    shareTokenHash,
    hostUserId: host.id,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    status: "OPEN",
    placedOrderId: null,
    expiresAt,
    createdAt: now,
    participants: [hostParticipant],
    items: [],
  };

  const pool = getPool();
  if (!pool) {
    getMemGroups().set(groupId, group);
    return { ok: true, shareToken, group, hostParticipantId: hostPartId };
  }

  await ensureGroupTables(pool);
  await pool.query(
    `INSERT INTO group_orders (id, share_token_hash, host_user_id, restaurant_id, restaurant_name, status, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, 'OPEN', $6, $7)`,
    [
      group.id,
      group.shareTokenHash,
      group.hostUserId,
      group.restaurantId,
      group.restaurantName,
      group.expiresAt,
      group.createdAt,
    ]
  );
  await pool.query(
    `INSERT INTO group_participants (id, group_id, user_id, name, diet, allergens, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      hostParticipant.id,
      group.id,
      hostParticipant.userId ?? null,
      hostParticipant.name,
      hostParticipant.diet,
      hostParticipant.allergens,
      hostParticipant.createdAt,
    ]
  );

  return { ok: true, shareToken, group, hostParticipantId: hostPartId };
}

export async function getGroupOrderView(
  shareToken: string,
  nowMs = Date.now()
): Promise<
  { ok: true; group: GroupOrderRecord; subtotal: number } | { ok: false; error: string }
> {
  const loaded = await loadGroupByToken(shareToken);
  if (!loaded) return { ok: false, error: "Group order link not found." };
  if (loaded.status === "OPEN" && nowMs > Date.parse(loaded.expiresAt)) {
    return { ok: false, error: "This group order link has expired." };
  }
  const subtotal = loaded.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  return { ok: true, group: loaded, subtotal };
}

export async function joinGroupOrder(
  shareToken: string,
  profile: { name: string; diet: DietType; allergens: string[]; userId?: string },
  nowMs = Date.now()
): Promise<
  { ok: true; participant: GroupParticipant; group: GroupOrderRecord } | { ok: false; error: string }
> {
  const check = validateOpenGroup(await loadGroupByToken(shareToken), nowMs);
  if (!check.ok) return check;
  const group = check.group;

  const participant: GroupParticipant = {
    id: `part_${crypto.randomUUID()}`,
    groupId: group.id,
    userId: profile.userId,
    name: profile.name.trim(),
    diet: profile.diet,
    allergens: profile.allergens.map(normalizeAllergen).filter(Boolean),
    createdAt: new Date().toISOString(),
  };

  const pool = getPool();
  if (!pool) {
    group.participants.push(participant);
    return { ok: true, participant, group };
  }

  await ensureGroupTables(pool);
  await pool.query(
    `INSERT INTO group_participants (id, group_id, user_id, name, diet, allergens, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      participant.id,
      group.id,
      participant.userId ?? null,
      participant.name,
      participant.diet,
      participant.allergens,
      participant.createdAt,
    ]
  );

  const updated = (await loadGroupByToken(shareToken))!;
  return { ok: true, participant, group: updated };
}

export async function addGroupItem(
  shareToken: string,
  participantId: string,
  dishId: string,
  quantity = 1,
  nowMs = Date.now()
): Promise<{ ok: true; group: GroupOrderRecord } | { ok: false; error: string }> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CART_ITEM_QUANTITY) {
    return {
      ok: false,
      error: `Quantity must be between 1 and ${MAX_CART_ITEM_QUANTITY}.`,
    };
  }

  const check = validateOpenGroup(await loadGroupByToken(shareToken), nowMs);
  if (!check.ok) return check;
  const group = check.group;

  const participant = group.participants.find((p) => p.id === participantId);
  if (!participant) {
    return { ok: false, error: "Join the group order before adding items." };
  }

  const dish = getDishById(dishId);
  if (!dish || dish.restaurant_id !== group.restaurantId) {
    return {
      ok: false,
      error: "Dish not found for this group order's restaurant.",
    };
  }

  // Enforce this participant's own diet & allergens independently of the host.
  const guardrail = checkDishAllowed(dish, {
    diet: participant.diet,
    allergens: participant.allergens,
  });
  if (!guardrail.allowed) {
    return { ok: false, error: guardrail.reason };
  }

  const existing = group.items.find(
    (i) => i.participantId === participantId && i.dishId === dish.id
  );
  if (existing && existing.quantity + quantity > MAX_CART_ITEM_QUANTITY) {
    return {
      ok: false,
      error: `Quantity cannot exceed ${MAX_CART_ITEM_QUANTITY} per dish.`,
    };
  }

  const pool = getPool();
  if (!pool) {
    if (existing) {
      existing.quantity += quantity;
    } else {
      group.items.push({
        id: `gi_${crypto.randomUUID()}`,
        groupId: group.id,
        participantId: participant.id,
        participantName: participant.name,
        dishId: dish.id,
        dishName: dish.name,
        price: dish.price,
        quantity,
      });
    }
    return { ok: true, group };
  }

  await ensureGroupTables(pool);
  if (existing) {
    await pool.query(`UPDATE group_items SET quantity = $1 WHERE id = $2`, [
      existing.quantity + quantity,
      existing.id,
    ]);
  } else {
    await pool.query(
      `INSERT INTO group_items (id, group_id, participant_id, dish_id, dish_name, price, quantity)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        `gi_${crypto.randomUUID()}`,
        group.id,
        participant.id,
        dish.id,
        dish.name,
        dish.price,
        quantity,
      ]
    );
  }
  return { ok: true, group: (await loadGroupByToken(shareToken))! };
}

export async function updateGroupItemQuantity(
  shareToken: string,
  participantId: string,
  itemId: string,
  quantity: number,
  nowMs = Date.now()
): Promise<{ ok: true; group: GroupOrderRecord } | { ok: false; error: string }> {
  if (!Number.isInteger(quantity) || quantity > MAX_CART_ITEM_QUANTITY) {
    return {
      ok: false,
      error: `Quantity cannot exceed ${MAX_CART_ITEM_QUANTITY}.`,
    };
  }

  const check = validateOpenGroup(await loadGroupByToken(shareToken), nowMs);
  if (!check.ok) return check;
  const group = check.group;

  const item = group.items.find((i) => i.id === itemId);
  if (!item) return { ok: false, error: "Item not found." };
  if (item.participantId !== participantId) {
    return {
      ok: false,
      error: "You can only update or remove your own items.",
    };
  }

  const pool = getPool();
  if (!pool) {
    if (quantity <= 0) {
      group.items = group.items.filter((i) => i.id !== itemId);
    } else {
      item.quantity = quantity;
    }
    return { ok: true, group };
  }

  await ensureGroupTables(pool);
  if (quantity <= 0) {
    await pool.query(`DELETE FROM group_items WHERE id = $1`, [itemId]);
  } else {
    await pool.query(`UPDATE group_items SET quantity = $1 WHERE id = $2`, [
      quantity,
      itemId,
    ]);
  }
  return { ok: true, group: (await loadGroupByToken(shareToken))! };
}

export async function revokeGroupOrder(
  shareToken: string,
  hostUser: UserProfile
): Promise<{ ok: true } | { ok: false; error: string }> {
  const group = await loadGroupByToken(shareToken);
  if (!group) return { ok: false, error: "Group order not found." };
  if (group.hostUserId !== hostUser.id) {
    return { ok: false, error: "Only the group host can revoke this link." };
  }

  const pool = getPool();
  if (!pool) {
    group.status = "REVOKED";
    return { ok: true };
  }

  await ensureGroupTables(pool);
  await pool.query(`UPDATE group_orders SET status = 'REVOKED' WHERE id = $1`, [
    group.id,
  ]);
  return { ok: true };
}

function hashGroupItems(group: GroupOrderRecord): string {
  const payload = group.items
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((i) => `${i.dishId}:${i.quantity}:${i.price}`)
    .join("|");
  return crypto.createHash("sha256").update(`${group.id}|${payload}`).digest("hex");
}

export async function previewGroupOrder(
  shareToken: string,
  hostUser: UserProfile,
  nowMs = Date.now()
): Promise<
  | {
      ok: true;
      confirmationId: string;
      totalAmount: number;
      requiresReconfirm: boolean;
      warning: string | null;
    }
  | { ok: false; error: string }
> {
  const check = validateOpenGroup(await loadGroupByToken(shareToken), nowMs);
  if (!check.ok) return check;
  const group = check.group;

  if (group.hostUserId !== hostUser.id) {
    return {
      ok: false,
      error: "Only the group host can preview and place the group order.",
    };
  }
  if (group.items.length === 0) {
    return { ok: false, error: "Group cart is empty." };
  }

  const totalAmount = group.items.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0
  );
  const budget = checkBudget(totalAmount, hostUser.budget);
  const confirmationId = `gconf_${crypto.randomUUID()}`;

  await saveConfirmation({
    id: confirmationId,
    userId: hostUser.id,
    restaurantId: group.restaurantId,
    cartHash: hashGroupItems(group),
    totalAmount,
    requiresReconfirm: budget.requiresReconfirm,
    expiresAt: new Date(nowMs + CONFIRMATION_TTL_MS).toISOString(),
    createdAt: new Date(nowMs).toISOString(),
  });

  return {
    ok: true,
    confirmationId,
    totalAmount,
    requiresReconfirm: budget.requiresReconfirm,
    warning: budget.warning,
  };
}

export async function placeGroupOrder(
  shareToken: string,
  hostUser: UserProfile,
  confirmationId: string,
  reconfirmOverLimit = false,
  nowMs = Date.now()
): Promise<{ ok: true; order: Order } | { ok: false; error: string }> {
  const check = validateOpenGroup(await loadGroupByToken(shareToken), nowMs);
  if (!check.ok) return check;
  const group = check.group;

  if (group.hostUserId !== hostUser.id) {
    return {
      ok: false,
      error: "Only the group host can place the group order.",
    };
  }
  if (!confirmationId.trim()) {
    return { ok: false, error: "Confirmation ID from preview is required." };
  }
  if (group.items.length === 0) {
    return { ok: false, error: "Group cart is empty." };
  }

  const conf = await getConfirmation(confirmationId.trim(), hostUser.id);
  if (!conf || nowMs > Date.parse(conf.expiresAt)) {
    return { ok: false, error: "Confirmation not found or expired. Preview again." };
  }
  if (conf.cartHash !== hashGroupItems(group)) {
    return {
      ok: false,
      error: "Group cart changed after preview. Please run preview again.",
    };
  }

  // Merge duplicate dishIds across participants into order items
  const merged = new Map<
    string,
    { dishId: string; dishName: string; price: number; quantity: number }
  >();
  for (const item of group.items) {
    const cur = merged.get(item.dishId);
    if (cur) cur.quantity += item.quantity;
    else {
      merged.set(item.dishId, {
        dishId: item.dishId,
        dishName: item.dishName,
        price: item.price,
        quantity: item.quantity,
      });
    }
  }

  const totalAmount = group.items.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0
  );
  if (totalAmount > 2000 && !reconfirmOverLimit) {
    return {
      ok: false,
      error: `Group total Rs ${totalAmount} exceeds Rs 2000. Explicit re-confirmation is required.`,
    };
  }

  const order: Order = {
    id: `ord_${crypto.randomUUID()}`,
    userId: hostUser.id,
    restaurantId: group.restaurantId,
    restaurantName: group.restaurantName,
    items: Array.from(merged.values()),
    totalAmount,
    status: "PLACED",
    placedAt: new Date(nowMs).toISOString(),
    cancelledAt: null,
  };

  const committed = await placeOrderTransaction(order, confirmationId.trim());
  if (!committed) {
    return {
      ok: false,
      error: "Confirmation invalid, expired, or already used.",
    };
  }

  const pool = getPool();
  if (!pool) {
    group.status = "PLACED";
    group.placedOrderId = order.id;
  } else {
    await ensureGroupTables(pool);
    await pool.query(
      `UPDATE group_orders SET status = 'PLACED', placed_order_id = $1 WHERE id = $2`,
      [order.id, group.id]
    );
  }

  return { ok: true, order };
}
