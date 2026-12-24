import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, stripPasswordHash } from "@/lib/auth";
import { isSupportedCity, normalizeSupportedCity, SUPPORTED_CITIES } from "@/lib/cities";
import { getCanonicalAppOrigin, sendVerificationEmail } from "@/lib/email";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { createUser, findUserByEmail } from "@/lib/store";

const signupSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  name: z.string().trim().max(100).default(""),
  address: z.string().trim().max(300).default(""),
  city: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .default("Bengaluru")
    .refine((c) => isSupportedCity(c), {
      message: `Unsupported city. Supported cities: ${SUPPORTED_CITIES.join(", ")}.`,
    })
    .transform((c) => normalizeSupportedCity(c) ?? "Bengaluru"),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string().trim().min(1)).default([]),
  budget: z.number().int().positive().max(100000).default(500),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`signup:ip:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many signup attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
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

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid signup data." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const existing = await findUserByEmail(data.email);
  if (existing) {
    // Return a generic response so callers cannot enumerate registered emails.
    return NextResponse.json(
      {
        requiresVerification: true,
        emailSent: true,
        message:
          "If your email is eligible, check your inbox for the verification link before signing in.",
      },
      { status: 201 }
    );
  }

  const verificationToken = crypto.randomBytes(32).toString("hex");
  const verificationExpiresAt = new Date(
    Date.now() + 24 * 60 * 60 * 1000
  ).toISOString();

  const passwordHash = await hashPassword(data.password);
  const created = await createUser({
    id: `usr_${crypto.randomUUID()}`,
    email: data.email.toLowerCase(),
    passwordHash,
    name: data.name,
    address: data.address,
    city: data.city,
    diet: data.diet,
    allergens: data.allergens.map((a) => a.toLowerCase()),
    budget: data.budget,
    emailVerified: false,
    verificationToken,
    verificationExpiresAt,
    createdAt: new Date().toISOString(),
  });

  const origin = getCanonicalAppOrigin(request.url);
  const verifyUrl = `${origin}/verify-email?token=${verificationToken}`;
  const mailResult = await sendVerificationEmail(created.email, verifyUrl);

  return NextResponse.json(
    {
      user: stripPasswordHash(created),
      requiresVerification: true,
      emailSent: mailResult.sent,
      message: mailResult.sent
        ? "Account created. Check your email for the verification link before signing in."
        : "Account created, but no email provider is configured (RESEND_API_KEY / EMAIL_FROM). Email verification cannot be sent without configuring an email provider.",
    },
    { status: 201 }
  );
}
