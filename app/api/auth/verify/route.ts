import { NextResponse } from "next/server";
import { z } from "zod";
import { signToken, stripPasswordHash } from "@/lib/auth";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { findUserByVerificationToken, markEmailVerified } from "@/lib/store";

const verifySchema = z.object({
  token: z.string().trim().min(16, "Invalid verification token."),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`verify:ip:${ip}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many verification attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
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

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid verification token." },
      { status: 400 }
    );
  }

  const user = await findUserByVerificationToken(parsed.data.token);
  if (!user) {
    return NextResponse.json(
      { error: "Verification link is invalid or already used." },
      { status: 400 }
    );
  }

  if (
    user.verificationExpiresAt &&
    Date.now() > Date.parse(user.verificationExpiresAt)
  ) {
    return NextResponse.json(
      { error: "Verification link has expired." },
      { status: 400 }
    );
  }

  const updated = await markEmailVerified(user.id);
  if (!updated) {
    return NextResponse.json(
      { error: "Verification link is invalid or already used." },
      { status: 400 }
    );
  }

  const sessionToken = signToken(updated.id);
  const response = NextResponse.json({
    ok: true,
    user: stripPasswordHash(updated),
  });
  response.cookies.set("twiggy_session", sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
