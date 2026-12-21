import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  recordFailedLogin,
  signToken,
  stripPasswordHash,
  verifyPassword,
} from "@/lib/auth";
import { findUserByEmail } from "@/lib/store";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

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
  const rateKey = `${email}|${getClientIp(request)}`;
  const limit = checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many login attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      { status: 429 }
    );
  }

  const user = await findUserByEmail(email);
  if (!user) {
    recordFailedLogin(rateKey);
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    recordFailedLogin(rateKey);
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  clearLoginAttempts(rateKey);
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
