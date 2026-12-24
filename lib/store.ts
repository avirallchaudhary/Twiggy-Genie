import { Pool } from "pg";
import type {
  Cart,
  CartItem,
  Confirmation,
  DietType,
  Order,
  OrderItem,
  OrderStatus,
  UserProfile,
  UserRecord,
} from "./types.ts";

interface MemoryStore {
  users: Map<string, UserRecord>;
  usersByEmail: Map<string, string>;
  carts: Map<string, Cart>;
  confirmations: Map<string, Confirmation>;
  orders: Map<string, Order>;
  revokedSessions: Map<string, number>;
}

const globalForStore = globalThis as typeof globalThis & {
  __twiggyMemoryStore?: MemoryStore;
  __twiggyStoreLogged?: boolean;
  __twiggyPgPool?: Pool;
  __twiggyRevokedSessionsReady?: boolean;
};

function getMemoryStore(): MemoryStore {
  if (!globalForStore.__twiggyMemoryStore) {
    globalForStore.__twiggyMemoryStore = {
      users: new Map(),
      usersByEmail: new Map(),
      carts: new Map(),
      confirmations: new Map(),
      orders: new Map(),
      revokedSessions: new Map(),
    };
  }
  if (!globalForStore.__twiggyMemoryStore.revokedSessions) {
    globalForStore.__twiggyMemoryStore.revokedSessions = new Map();
  }
  return globalForStore.__twiggyMemoryStore;
}

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL is missing. Set it in .env.local or Vercel environment variables."
    );
  }
  return url;
}

export function buildPgSslConfig(
  url: string
): { rejectUnauthorized: boolean; ca?: string } | undefined {
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  if (isLocal) return undefined;

  const ca = process.env.PG_CA_CERT?.trim();
  if (ca) {
    return {
      rejectUnauthorized: true,
      ca: ca.replace(/\\n/g, "\n"),
    };
  }
  return { rejectUnauthorized: true };
}

export function getPool(): Pool | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "DATABASE_URL is missing. Set it in .env.local or Vercel environment variables."
      );
    }
    if (!globalForStore.__twiggyStoreLogged) {
      console.info("Store: using in-memory fallback (DATABASE_URL not set).");
      globalForStore.__twiggyStoreLogged = true;
    }
    return null;
  }

  if (!globalForStore.__twiggyPgPool) {
    globalForStore.__twiggyPgPool = new Pool({
      connectionString: url,
      max: 5,
      ssl: buildPgSslConfig(url),
    });
  }
  if (!globalForStore.__twiggyStoreLogged) {
    console.info("Store: using PostgreSQL.");
    globalForStore.__twiggyStoreLogged = true;
  }
  return globalForStore.__twiggyPgPool;
}

function emptyCart(userId: string): Cart {
  return {
    userId,
    restaurantId: null,
    restaurantName: null,
    items: [],
    subtotal: 0,
    updatedAt: new Date().toISOString(),
  };
}

function mapUserRow(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    name: String(row.name ?? ""),
    address: String(row.address ?? ""),
    city: String(row.city ?? "Bengaluru"),
    diet: String(row.diet ?? "veg") as DietType,
    allergens: Array.isArray(row.allergens) ? row.allergens.map(String) : [],
    budget: Number(row.budget ?? 500),
    emailVerified:
      row.email_verified === undefined ? true : Boolean(row.email_verified),
    verificationToken: row.verification_token
      ? String(row.verification_token)
      : null,
    verificationExpiresAt: row.verification_expires_at
      ? new Date(String(row.verification_expires_at)).toISOString()
      : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function createUser(user: UserRecord): Promise<UserRecord> {
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    mem.users.set(user.id, user);
    mem.usersByEmail.set(user.email.toLowerCase(), user.id);
    return user;
  }

  const res = await pool.query(
    `INSERT INTO users (id, email, password_hash, name, address, city, diet, allergens, budget, email_verified, verification_token, verification_expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING *`,
    [
      user.id,
      user.email.toLowerCase(),
      user.passwordHash,
      user.name,
      user.address,
      user.city,
      user.diet,
      user.allergens,
      user.budget,
      user.emailVerified ?? true,
      user.verificationToken ?? null,
      user.verificationExpiresAt ?? null,
      user.createdAt,
    ]
  );
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function findUserByVerificationToken(
  token: string
): Promise<UserRecord | null> {
  const pool = getPool();
  if (!pool) {
    for (const u of getMemoryStore().users.values()) {
      if (u.verificationToken === token) return u;
    }
    return null;
  }

  const res = await pool.query(
    `SELECT * FROM users WHERE verification_token = $1 LIMIT 1`,
    [token]
  );
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function markEmailVerified(
  userId: string
): Promise<UserRecord | null> {
  const pool = getPool();
  if (!pool) {
    const user = getMemoryStore().users.get(userId);
    if (!user || !user.verificationToken) return null;
    user.emailVerified = true;
    user.verificationToken = null;
    user.verificationExpiresAt = null;
    return user;
  }

  const res = await pool.query(
    `UPDATE users
     SET email_verified = TRUE, verification_token = NULL, verification_expires_at = NULL
     WHERE id = $1 AND verification_token IS NOT NULL
     RETURNING *`,
    [userId]
  );
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function rotateVerificationToken(
  email: string,
  newToken: string,
  expiresAt: string
): Promise<UserRecord | null> {
  const normalized = email.toLowerCase();
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    const id = mem.usersByEmail.get(normalized);
    if (!id) return null;
    const user = mem.users.get(id);
    if (!user || user.emailVerified !== false) return null;
    user.verificationToken = newToken;
    user.verificationExpiresAt = expiresAt;
    return user;
  }

  const res = await pool.query(
    `UPDATE users
     SET verification_token = $2, verification_expires_at = $3
     WHERE email = $1 AND email_verified = FALSE
     RETURNING *`,
    [normalized, newToken, expiresAt]
  );
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.toLowerCase();
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    const id = mem.usersByEmail.get(normalized);
    return id ? (mem.users.get(id) ?? null) : null;
  }

  const res = await pool.query(`SELECT * FROM users WHERE email = $1 LIMIT 1`, [
    normalized,
  ]);
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  const pool = getPool();
  if (!pool) {
    return getMemoryStore().users.get(id) ?? null;
  }

  const res = await pool.query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [id]);
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function updateUserProfile(
  userId: string,
  patch: Partial<
    Pick<UserProfile, "name" | "address" | "city" | "diet" | "allergens" | "budget">
  >
): Promise<UserProfile | null> {
  const existing = await findUserById(userId);
  if (!existing) return null;

  const updated: UserRecord = {
    ...existing,
    name: patch.name ?? existing.name,
    address: patch.address ?? existing.address,
    city: patch.city ?? existing.city,
    diet: patch.diet ?? existing.diet,
    allergens: patch.allergens ?? existing.allergens,
    budget: patch.budget ?? existing.budget,
  };

  const pool = getPool();
  if (!pool) {
    getMemoryStore().users.set(userId, updated);
    const { passwordHash: _, ...profile } = updated;
    void _;
    return profile;
  }

  const res = await pool.query(
    `UPDATE users
     SET name = $2, address = $3, city = $4, diet = $5, allergens = $6, budget = $7
     WHERE id = $1
     RETURNING *`,
    [
      userId,
      updated.name,
      updated.address,
      updated.city,
      updated.diet,
      updated.allergens,
      updated.budget,
    ]
  );
  if (res.rows.length === 0) return null;
  const mapped = mapUserRow(res.rows[0] as Record<string, unknown>);
  const { passwordHash: _, ...profile } = mapped;
  void _;
  return profile;
}

export async function getCart(userId: string): Promise<Cart> {
  const pool = getPool();
  if (!pool) {
    const existing = getMemoryStore().carts.get(userId);
    return existing ? structuredClone(existing) : emptyCart(userId);
  }

  const cartRes = await pool.query(`SELECT * FROM carts WHERE user_id = $1`, [
    userId,
  ]);
  if (cartRes.rows.length === 0) {
    return emptyCart(userId);
  }

  const cartRow = cartRes.rows[0] as Record<string, unknown>;
  const itemsRes = await pool.query(
    `SELECT dish_id, dish_name, price, quantity FROM cart_items WHERE user_id = $1 ORDER BY dish_id`,
    [userId]
  );
  const items: CartItem[] = itemsRes.rows.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      dishId: String(row.dish_id),
      dishName: String(row.dish_name),
      price: Number(row.price),
      quantity: Number(row.quantity),
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return {
    userId,
    restaurantId: cartRow.restaurant_id ? String(cartRow.restaurant_id) : null,
    restaurantName: cartRow.restaurant_name ? String(cartRow.restaurant_name) : null,
    items,
    subtotal,
    updatedAt: new Date(String(cartRow.updated_at)).toISOString(),
  };
}

export async function saveCart(cart: Cart): Promise<Cart> {
  const pool = getPool();
  if (!pool) {
    const copy = structuredClone(cart);
    getMemoryStore().carts.set(cart.userId, copy);
    return copy;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO carts (user_id, restaurant_id, restaurant_name, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
       SET restaurant_id = EXCLUDED.restaurant_id,
           restaurant_name = EXCLUDED.restaurant_name,
           updated_at = EXCLUDED.updated_at`,
      [cart.userId, cart.restaurantId, cart.restaurantName, cart.updatedAt]
    );
    await client.query(`DELETE FROM cart_items WHERE user_id = $1`, [cart.userId]);
    for (const item of cart.items) {
      await client.query(
        `INSERT INTO cart_items (user_id, dish_id, dish_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [cart.userId, item.dishId, item.dishName, item.price, item.quantity]
      );
    }
    await client.query("COMMIT");
    return cart;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function clearCart(userId: string): Promise<Cart> {
  const cleared = emptyCart(userId);
  return saveCart(cleared);
}

export async function saveConfirmation(conf: Confirmation): Promise<Confirmation> {
  const pool = getPool();
  if (!pool) {
    getMemoryStore().confirmations.set(conf.id, structuredClone(conf));
    return conf;
  }

  await pool.query(
    `INSERT INTO confirmations (id, user_id, restaurant_id, cart_hash, total_amount, requires_reconfirm, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      conf.id,
      conf.userId,
      conf.restaurantId,
      conf.cartHash,
      conf.totalAmount,
      conf.requiresReconfirm,
      conf.expiresAt,
      conf.createdAt,
    ]
  );
  return conf;
}

export async function getConfirmation(
  id: string,
  userId: string
): Promise<Confirmation | null> {
  const pool = getPool();
  if (!pool) {
    const conf = getMemoryStore().confirmations.get(id);
    if (!conf || conf.userId !== userId) return null;
    return structuredClone(conf);
  }

  const res = await pool.query(
    `SELECT * FROM confirmations WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, userId]
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    restaurantId: String(row.restaurant_id),
    cartHash: String(row.cart_hash),
    totalAmount: Number(row.total_amount),
    requiresReconfirm: Boolean(row.requires_reconfirm),
    expiresAt: new Date(String(row.expires_at)).toISOString(),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function deleteConfirmation(id: string, userId: string): Promise<void> {
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    const conf = mem.confirmations.get(id);
    if (conf && conf.userId === userId) {
      mem.confirmations.delete(id);
    }
    return;
  }

  await pool.query(`DELETE FROM confirmations WHERE id = $1 AND user_id = $2`, [
    id,
    userId,
  ]);
}

export async function createOrder(order: Order): Promise<Order> {
  const pool = getPool();
  if (!pool) {
    getMemoryStore().orders.set(order.id, structuredClone(order));
    return order;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO orders (id, user_id, restaurant_id, restaurant_name, total_amount, status, placed_at, cancelled_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        order.id,
        order.userId,
        order.restaurantId,
        order.restaurantName,
        order.totalAmount,
        order.status,
        order.placedAt,
        order.cancelledAt,
      ]
    );
    for (const item of order.items) {
      await client.query(
        `INSERT INTO order_items (order_id, dish_id, dish_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [order.id, item.dishId, item.dishName, item.price, item.quantity]
      );
    }
    await client.query("COMMIT");
    return order;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Atomically consumes the confirmation, inserts the order and its items,
 * and clears the user's cart inside a single PostgreSQL transaction.
 */
export async function placeOrderTransaction(
  order: Order,
  confirmationId: string
): Promise<boolean> {
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    const conf = mem.confirmations.get(confirmationId);
    if (!conf || conf.userId !== order.userId) {
      return false;
    }
    mem.confirmations.delete(confirmationId);
    mem.orders.set(order.id, structuredClone(order));
    mem.carts.set(order.userId, emptyCart(order.userId));
    return true;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const consumed = await client.query(
      `DELETE FROM confirmations WHERE id = $1 AND user_id = $2 RETURNING id`,
      [confirmationId, order.userId]
    );
    if ((consumed.rowCount ?? 0) === 0) {
      await client.query("ROLLBACK");
      return false;
    }

    await client.query(
      `INSERT INTO orders (id, user_id, restaurant_id, restaurant_name, total_amount, status, placed_at, cancelled_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        order.id,
        order.userId,
        order.restaurantId,
        order.restaurantName,
        order.totalAmount,
        order.status,
        order.placedAt,
        order.cancelledAt,
      ]
    );
    for (const item of order.items) {
      await client.query(
        `INSERT INTO order_items (order_id, dish_id, dish_name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [order.id, item.dishId, item.dishName, item.price, item.quantity]
      );
    }

    await client.query(`DELETE FROM cart_items WHERE user_id = $1`, [
      order.userId,
    ]);
    await client.query(
      `UPDATE carts SET restaurant_id = NULL, restaurant_name = NULL, updated_at = NOW() WHERE user_id = $1`,
      [order.userId]
    );

    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function fetchOrderItems(pool: Pool, orderId: string): Promise<OrderItem[]> {
  const res = await pool.query(
    `SELECT dish_id, dish_name, price, quantity FROM order_items WHERE order_id = $1 ORDER BY dish_id`,
    [orderId]
  );
  return res.rows.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      dishId: String(row.dish_id),
      dishName: String(row.dish_name),
      price: Number(row.price),
      quantity: Number(row.quantity),
    };
  });
}

export async function getOrder(id: string, userId: string): Promise<Order | null> {
  const pool = getPool();
  if (!pool) {
    const order = getMemoryStore().orders.get(id);
    if (!order || order.userId !== userId) return null;
    return structuredClone(order);
  }

  const res = await pool.query(
    `SELECT * FROM orders WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, userId]
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0] as Record<string, unknown>;
  const items = await fetchOrderItems(pool, id);
  return {
    id: String(row.id),
    userId: String(row.user_id),
    restaurantId: String(row.restaurant_id),
    restaurantName: String(row.restaurant_name),
    items,
    totalAmount: Number(row.total_amount),
    status: String(row.status) as OrderStatus,
    placedAt: new Date(String(row.placed_at)).toISOString(),
    cancelledAt: row.cancelled_at
      ? new Date(String(row.cancelled_at)).toISOString()
      : null,
  };
}

export async function listOrders(userId: string): Promise<Order[]> {
  const pool = getPool();
  if (!pool) {
    return Array.from(getMemoryStore().orders.values())
      .filter((o) => o.userId === userId)
      .map((o) => structuredClone(o));
  }

  const res = await pool.query(
    `SELECT * FROM orders WHERE user_id = $1 ORDER BY placed_at DESC`,
    [userId]
  );
  const orders: Order[] = [];
  for (const r of res.rows) {
    const row = r as Record<string, unknown>;
    const id = String(row.id);
    const items = await fetchOrderItems(pool, id);
    orders.push({
      id,
      userId: String(row.user_id),
      restaurantId: String(row.restaurant_id),
      restaurantName: String(row.restaurant_name),
      items,
      totalAmount: Number(row.total_amount),
      status: String(row.status) as OrderStatus,
      placedAt: new Date(String(row.placed_at)).toISOString(),
      cancelledAt: row.cancelled_at
        ? new Date(String(row.cancelled_at)).toISOString()
        : null,
    });
  }
  return orders;
}

export async function updateOrderStatus(
  id: string,
  userId: string,
  status: OrderStatus,
  cancelledAt: string | null = null
): Promise<Order | null> {
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    const order = mem.orders.get(id);
    if (!order || order.userId !== userId) return null;
    order.status = status;
    order.cancelledAt = cancelledAt;
    return structuredClone(order);
  }

  await pool.query(
    `UPDATE orders SET status = $3, cancelled_at = $4 WHERE id = $1 AND user_id = $2`,
    [id, userId, status, cancelledAt]
  );
  return getOrder(id, userId);
}

async function ensureRevokedSessionsTable(pool: Pool): Promise<void> {
  if (globalForStore.__twiggyRevokedSessionsReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS revoked_sessions (
      jti TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_revoked_sessions_expires_at
      ON revoked_sessions(expires_at);
  `);
  globalForStore.__twiggyRevokedSessionsReady = true;
}

export async function revokeSessionToken(
  jti: string,
  userId: string,
  expiresAtSec: number
): Promise<void> {
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    const nowMs = Date.now();
    for (const [k, expMs] of mem.revokedSessions.entries()) {
      if (expMs <= nowMs) mem.revokedSessions.delete(k);
    }
    mem.revokedSessions.set(jti, expiresAtSec * 1000);
    return;
  }

  await ensureRevokedSessionsTable(pool);
  await pool.query(
    `DELETE FROM revoked_sessions WHERE expires_at < NOW()`
  );
  await pool.query(
    `INSERT INTO revoked_sessions (jti, user_id, expires_at)
     VALUES ($1, $2, to_timestamp($3))
     ON CONFLICT (jti) DO NOTHING`,
    [jti, userId, expiresAtSec]
  );
}

export async function isSessionTokenRevoked(jti: string): Promise<boolean> {
  const pool = getPool();
  if (!pool) {
    const mem = getMemoryStore();
    const expMs = mem.revokedSessions.get(jti);
    if (!expMs) return false;
    if (expMs <= Date.now()) {
      mem.revokedSessions.delete(jti);
      return false;
    }
    return true;
  }

  await ensureRevokedSessionsTable(pool);
  const res = await pool.query(
    `SELECT 1 FROM revoked_sessions WHERE jti = $1 AND expires_at > NOW() LIMIT 1`,
    [jti]
  );
  return (res.rowCount ?? 0) > 0;
}
