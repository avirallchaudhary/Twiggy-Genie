import { NextResponse } from "next/server";
import { z } from "zod";
import { signToken, stripPasswordHash, verifyPassword } from "@/lib/auth";
import {
  checkRateLimitStatus,
  clearRateLimitKey,
  consumeRateLimit,
  getClientIp,
} from "@/lib/rate-limit";
import { findUserByEmail } from "@/lib/store";

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid login data." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const rateKey = `login:${email}|${getClientIp(request)}`;
  const limit = await checkRateLimitStatus(rateKey, LOGIN_MAX_ATTEMPTS);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many login attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  const user = await findUserByEmail(email);
  if (!user) {
    await consumeRateLimit(rateKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    await consumeRateLimit(rateKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  if (user.emailVerified === false) {
    return NextResponse.json(
      { error: "Please verify your email address before signing in." },
      { status: 403 }
    );
  }

  await clearRateLimitKey(rateKey);
  const token = signToken(user.id);
  const response = NextResponse.json({
    user: stripPasswordHash(user),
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
