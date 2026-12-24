import crypto from "node:crypto";
import {
  getAuthenticatedUser,
  hashPassword,
  signToken,
  stripPasswordHash,
} from "./auth.ts";
import { consumeRateLimit, getClientIp } from "./rate-limit.ts";
import { createUser } from "./store.ts";
import type { UserProfile } from "./types.ts";

export function isDemoAuthEnabled(
  nodeEnv = process.env.NODE_ENV,
  flagValue = process.env.ENABLE_DEMO_AUTH
): boolean {
  const flag = flagValue?.trim().toLowerCase();
  if (nodeEnv === "production") {
    return flag === "true";
  }
  return flag !== "false";
}

export interface DemoAuthResult {
  status: number;
  body: { user: UserProfile; token: string } | { error: string };
  headers?: Record<string, string>;
  cookieToken?: string;
}

export async function handleDemoAuthRequest(
  request: Request
): Promise<DemoAuthResult> {
  if (!isDemoAuthEnabled()) {
    return {
      status: 403,
      body: { error: "Demo authentication is disabled." },
    };
  }

  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`demo:ip:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return {
      status: 429,
      body: {
        error: `Too many demo sessions requested. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    };
  }

  // Reuse an existing active demo session to avoid creating duplicate synthetic rows.
  const existing = await getAuthenticatedUser(request);
  if (existing && existing.email.endsWith("@demo.local")) {
    const token = signToken(existing.id);
    return {
      status: 200,
      body: { user: existing, token },
      cookieToken: token,
    };
  }

  const id = `demo_${crypto.randomUUID()}`;
  const passwordHash = await hashPassword(
    crypto.randomBytes(16).toString("hex")
  );

  const created = await createUser({
    id,
    email: `${id}@demo.local`,
    passwordHash,
    name: "Guest User",
    address: "MG Road, Bengaluru",
    city: "Bengaluru",
    diet: "veg",
    allergens: [],
    budget: 500,
    emailVerified: true,
    createdAt: new Date().toISOString(),
  });

  const token = signToken(created.id);
  return {
    status: 200,
    body: { user: stripPasswordHash(created), token },
    cookieToken: token,
  };
}
