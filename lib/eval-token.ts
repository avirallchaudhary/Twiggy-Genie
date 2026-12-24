import crypto from "node:crypto";
import { z } from "zod";
import { hashPassword, signToken } from "./auth.ts";
import { consumeRateLimit, getClientIp } from "./rate-limit.ts";
import { createUser } from "./store.ts";

export const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string().trim().min(1)).default([]),
  city: z.string().trim().min(1, "City is required.").max(60),
  budget: z
    .number()
    .int("Budget must be a whole number.")
    .positive("Budget must be greater than zero.")
    .max(100000),
});

export interface EvalTokenHttpResult {
  status: number;
  body: { token: string } | { error: string };
  headers?: Record<string, string>;
}

/**
 * Validates an evaluation profile, enforces per-IP rate limiting, creates an
 * isolated synthetic user, and returns a signed MCP bearer token.
 */
export async function handleEvalTokenRequest(
  request: Request
): Promise<EvalTokenHttpResult> {
  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`eval:ip:${ip}`, 60, 15 * 60 * 1000);
  if (!limit.allowed) {
    return {
      status: 429,
      body: {
        error: `Too many requests. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    };
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return { status: 400, body: { error: "Invalid JSON body." } };
  }

  const parsed = evalTokenSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message ?? "Invalid eval profile." },
    };
  }

  try {
    const userId = `eval_${crypto.randomUUID()}`;
    const passwordHash = await hashPassword(
      crypto.randomBytes(16).toString("hex")
    );

    await createUser({
      id: userId,
      email: `${userId}@eval.local`,
      passwordHash,
      name: "Eval User",
      address: `${parsed.data.city} Centre`,
      city: parsed.data.city,
      diet: parsed.data.diet,
      allergens: parsed.data.allergens.map((a) => a.toLowerCase()),
      budget: parsed.data.budget,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    });

    const token = signToken(userId);
    return { status: 200, body: { token } };
  } catch {
    return {
      status: 500,
      body: { error: "Could not create evaluation session." },
    };
  }
}
