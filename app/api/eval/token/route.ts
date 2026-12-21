import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, signToken } from "@/lib/auth";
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

export async function POST(request: Request) {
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
