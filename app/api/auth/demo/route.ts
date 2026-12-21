import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword, signToken, stripPasswordHash } from "@/lib/auth";
import { createUser } from "@/lib/store";

export async function POST() {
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
