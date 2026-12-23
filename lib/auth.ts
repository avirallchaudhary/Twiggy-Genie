import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { findUserById } from "./store.ts";
import type { UserProfile, UserRecord } from "./types.ts";

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;

const globalForAuth = globalThis as typeof globalThis & {
  __twiggyDevSecret?: string;
  __twiggyAuthWarned?: boolean;
  __twiggyLoginAttempts?: Map<string, number[]>;
};

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret) return secret;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET is missing. Set it in .env.local or Vercel environment variables."
    );
  }

  if (!globalForAuth.__twiggyDevSecret) {
    globalForAuth.__twiggyDevSecret = crypto.randomBytes(32).toString("hex");
  }
  if (!globalForAuth.__twiggyAuthWarned) {
    console.warn(
      "Auth: AUTH_SECRET not set, using a temporary dev secret for this process."
    );
    globalForAuth.__twiggyAuthWarned = true;
  }
  return globalForAuth.__twiggyDevSecret;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function stripPasswordHash(user: UserRecord): UserProfile {
  const {
    passwordHash: _,
    verificationToken: __,
    verificationExpiresAt: ___,
    ...profile
  } = user;
  void _;
  void __;
  void ___;
  return profile;
}

export function signToken(userId: string): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      iat: nowSec,
      exp: nowSec + TOKEN_TTL_SECONDS,
    })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

export function verifyToken(token: string): { userId: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest();
  const actualSig = Buffer.from(sig, "base64url");

  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf-8")
    ) as { sub?: unknown; exp?: unknown };

    if (typeof parsed.sub !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Math.floor(Date.now() / 1000) > parsed.exp) {
      return null;
    }
    return { userId: parsed.sub };
  } catch {
    return null;
  }
}

function extractTokenFromRequest(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "twiggy_session") {
      const value = rest.join("=").trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export async function getAuthenticatedUser(
  request: Request
): Promise<UserProfile | null> {
  const token = extractTokenFromRequest(request);
  if (!token) return null;

  const verified = verifyToken(token);
  if (!verified) return null;

  const user = await findUserById(verified.userId);
  return user ? stripPasswordHash(user) : null;
}

export function isAdminUser(user: UserProfile | null): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(user.email.toLowerCase());
}

function getAttemptsMap(): Map<string, number[]> {
  if (!globalForAuth.__twiggyLoginAttempts) {
    globalForAuth.__twiggyLoginAttempts = new Map();
  }
  return globalForAuth.__twiggyLoginAttempts;
}

function pruneOldAttempts(timestamps: number[], nowMs: number): number[] {
  return timestamps.filter((t) => nowMs - t < RATE_LIMIT_WINDOW_MS);
}

export function checkLoginRateLimit(
  key: string,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSeconds?: number } {
  const map = getAttemptsMap();
  const recent = pruneOldAttempts(map.get(key) ?? [], nowMs);
  map.set(key, recent);

  if (recent.length >= RATE_LIMIT_MAX_ATTEMPTS) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((RATE_LIMIT_WINDOW_MS - (nowMs - oldest)) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true };
}

export function recordFailedLogin(key: string, nowMs = Date.now()): void {
  const map = getAttemptsMap();
  const recent = pruneOldAttempts(map.get(key) ?? [], nowMs);
  recent.push(nowMs);
  map.set(key, recent);
}

export function clearLoginAttempts(key: string): void {
  getAttemptsMap().delete(key);
}
