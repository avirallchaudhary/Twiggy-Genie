import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, signToken } from "@/lib/auth";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { createUser } from "@/lib/store";

const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string().trim().min(1)).default([]),
  city: z.string().trim().min(1, "City is required.").max(60),
  budget: z
    .number()
    .int("Budget must be a whole number.")
    .positive("Budget must be greater than zero.")
    .max(100000),
});

function timingSafeSecretEqual(provided: string, expected: string): boolean {
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expectedSecret = process.env.EVAL_SECRET?.trim();
  const providedSecret = request.headers.get("x-eval-secret")?.trim() ?? "";

  if (
    !expectedSecret ||
    !providedSecret ||
    !timingSafeSecretEqual(providedSecret, expectedSecret)
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`eval:ip:${ip}`, 60, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many requests. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = evalTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid eval profile." },
      { status: 400 }
    );
  }

  const userId = `eval_${crypto.randomUUID()}`;
  const passwordHash = await hashPassword(crypto.randomBytes(16).toString("hex"));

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
    createdAt: new Date().toISOString(),
  });

  const token = signToken(userId);
  return NextResponse.json({ token });
}
