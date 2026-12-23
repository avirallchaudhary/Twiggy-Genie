import { getPool } from "./store.ts";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  count: number;
}

interface MemoryRateEntry {
  count: number;
  resetAtMs: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __twiggyRateLimits?: Map<string, MemoryRateEntry>;
};

function getMemoryRateMap(): Map<string, MemoryRateEntry> {
  if (!globalForRateLimit.__twiggyRateLimits) {
    globalForRateLimit.__twiggyRateLimits = new Map();
  }
  return globalForRateLimit.__twiggyRateLimits;
}

/**
 * Extracts client IP only from platform-trusted headers when TRUST_PROXY=true
 * or running on Vercel, preventing client header spoofing.
 */
export function getClientIp(request: Request): string {
  const trustProxy =
    process.env.VERCEL === "1" || process.env.TRUST_PROXY === "true";
  if (!trustProxy) {
    return "direct";
  }

  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) {
    return vercelIp.split(",")[0]?.trim() || "direct";
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "direct";
  }

  return request.headers.get("x-real-ip")?.trim() || "direct";
}

/**
 * Atomically increments a rate-limit counter in PostgreSQL (or in-memory in
 * non-production when DATABASE_URL is unset) and returns whether the request is allowed.
 */
export async function consumeRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  nowMs = Date.now()
): Promise<RateLimitResult> {
  const pool = getPool();
  const nextResetIso = new Date(nowMs + windowMs).toISOString();

  if (!pool) {
    const map = getMemoryRateMap();
    const existing = map.get(key);
    let entry: MemoryRateEntry;
    if (!existing || existing.resetAtMs <= nowMs) {
      entry = { count: 1, resetAtMs: nowMs + windowMs };
    } else {
      entry = { count: existing.count + 1, resetAtMs: existing.resetAtMs };
    }
    map.set(key, entry);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.resetAtMs - nowMs) / 1000)
    );
    return {
      allowed: entry.count <= maxAttempts,
      retryAfterSeconds,
      count: entry.count,
    };
  }

  const res = await pool.query(
    `INSERT INTO rate_limits (key, count, reset_at, updated_at)
     VALUES ($1, 1, $2::timestamptz, NOW())
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.reset_at <= $3::timestamptz THEN 1
         ELSE rate_limits.count + 1
       END,
       reset_at = CASE
         WHEN rate_limits.reset_at <= $3::timestamptz THEN $2::timestamptz
         ELSE rate_limits.reset_at
       END,
       updated_at = NOW()
     RETURNING count, reset_at`,
    [key, nextResetIso, new Date(nowMs).toISOString()]
  );

  const row = res.rows[0] as { count: number; reset_at: Date | string };
  const count = Number(row.count);
  const resetAtMs = new Date(row.reset_at).getTime();
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));

  if (Math.random() < 0.05) {
    void cleanupExpiredRateLimits(nowMs);
  }

  return {
    allowed: count <= maxAttempts,
    retryAfterSeconds,
    count,
  };
}

/**
 * Checks whether a rate-limit key has already reached maxAttempts without incrementing.
 */
export async function checkRateLimitStatus(
  key: string,
  maxAttempts: number,
  nowMs = Date.now()
): Promise<RateLimitResult> {
  const pool = getPool();
  if (!pool) {
    const entry = getMemoryRateMap().get(key);
    if (!entry || entry.resetAtMs <= nowMs) {
      return { allowed: true, retryAfterSeconds: 0, count: 0 };
    }
    return {
      allowed: entry.count < maxAttempts,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAtMs - nowMs) / 1000)),
      count: entry.count,
    };
  }

  const res = await pool.query(
    `SELECT count, reset_at FROM rate_limits WHERE key = $1 AND reset_at > $2::timestamptz LIMIT 1`,
    [key, new Date(nowMs).toISOString()]
  );
  if (res.rows.length === 0) {
    return { allowed: true, retryAfterSeconds: 0, count: 0 };
  }

  const row = res.rows[0] as { count: number; reset_at: Date | string };
  const count = Number(row.count);
  const resetAtMs = new Date(row.reset_at).getTime();
  return {
    allowed: count < maxAttempts,
    retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
    count,
  };
}

export async function clearRateLimitKey(key: string): Promise<void> {
  const pool = getPool();
  if (!pool) {
    getMemoryRateMap().delete(key);
    return;
  }
  await pool.query(`DELETE FROM rate_limits WHERE key = $1`, [key]);
}

export async function cleanupExpiredRateLimits(
  nowMs = Date.now()
): Promise<number> {
  const pool = getPool();
  if (!pool) {
    const map = getMemoryRateMap();
    let removed = 0;
    for (const [k, v] of map.entries()) {
      if (v.resetAtMs <= nowMs) {
        map.delete(k);
        removed += 1;
      }
    }
    return removed;
  }
  const res = await pool.query(
    `DELETE FROM rate_limits WHERE reset_at <= $1::timestamptz`,
    [new Date(nowMs).toISOString()]
  );
  return res.rowCount ?? 0;
}
