import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCanonicalAppOrigin, sendVerificationEmail } from "@/lib/email";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { rotateVerificationToken } from "@/lib/store";

const resendSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

const GENERIC_MESSAGE =
  "If an unverified account exists for that email, a new verification link has been sent.";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimit = await consumeRateLimit(`resend:ip:${ip}`, 10, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        error: `Too many requests. Try again in ${ipLimit.retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = resendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid email address." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const acctLimit = await consumeRateLimit(`resend:acct:${email}`, 1, 60 * 1000);
  if (!acctLimit.allowed) {
    return NextResponse.json(
      {
        error: `Please wait ${acctLimit.retryAfterSeconds} seconds before requesting another link.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(acctLimit.retryAfterSeconds) },
      }
    );
  }

  const newToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const updated = await rotateVerificationToken(email, newToken, expiresAt);
  if (updated) {
    const origin = getCanonicalAppOrigin(request.url);
    const verifyUrl = `${origin}/verify-email?token=${newToken}`;
    await sendVerificationEmail(updated.email, verifyUrl);
  }

  return NextResponse.json({
    ok: true,
    message: GENERIC_MESSAGE,
  });
}
