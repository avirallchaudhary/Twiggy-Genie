import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, signToken, stripPasswordHash } from "@/lib/auth";
import { createUser, findUserByEmail } from "@/lib/store";

const signupSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  name: z.string().trim().max(100).default(""),
  address: z.string().trim().max(300).default(""),
  city: z.string().trim().min(1).max(60).default("Bengaluru"),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string().trim().min(1)).default([]),
  budget: z.number().int().positive().max(100000).default(500),
});

export async function POST(request: Request) {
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
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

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
    createdAt: new Date().toISOString(),
  });

  const token = signToken(created.id);
  const response = NextResponse.json(
    { user: stripPasswordHash(created), token },
    { status: 201 }
  );
  response.cookies.set("twiggy_session", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
