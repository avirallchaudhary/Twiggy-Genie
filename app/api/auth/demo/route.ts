import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getAuthenticatedUser,
  hashPassword,
  signToken,
  stripPasswordHash,
} from "@/lib/auth";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { createUser } from "@/lib/store";

function isDemoAuthEnabled(): boolean {
  const flag = process.env.ENABLE_DEMO_AUTH?.trim().toLowerCase();
  if (process.env.NODE_ENV === "production") {
    return flag === "true";
  }
  return flag !== "false";
}

export async function POST(request: Request) {
  if (!isDemoAuthEnabled()) {
    return NextResponse.json(
      { error: "Demo authentication is disabled." },
      { status: 403 }
    );
  }

  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`demo:ip:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many demo sessions requested. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  // Reuse an existing active demo session to avoid creating duplicate synthetic rows.
  const existing = await getAuthenticatedUser(request);
  if (existing && existing.email.endsWith("@demo.local")) {
    const token = signToken(existing.id);
    const response = NextResponse.json({ user: existing, token });
    response.cookies.set("twiggy_session", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  }

  const id = `demo_${crypto.randomUUID()}`;
  const passwordHash = await hashPassword(crypto.randomBytes(16).toString("hex"));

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
    createdAt: new Date().toISOString(),
  });

  const token = signToken(created.id);
  const response = NextResponse.json({
    user: stripPasswordHash(created),
    token,
  });
  response.cookies.set("twiggy_session", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
