import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { isSupportedCity, normalizeSupportedCity, SUPPORTED_CITIES } from "@/lib/cities";
import { updateUserProfile } from "@/lib/store";

const updateProfileSchema = z.object({
  name: z.string().trim().max(100).optional(),
  address: z.string().trim().max(300).optional(),
  city: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine((c) => isSupportedCity(c), {
      message: `Unsupported city. Supported cities: ${SUPPORTED_CITIES.join(", ")}.`,
    })
    .transform((c) => normalizeSupportedCity(c) ?? c)
    .optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string().trim().min(1)).optional(),
  budget: z.number().int().positive().max(100000).optional(),
});

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  return NextResponse.json({ user });
}

export async function PATCH(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
      { status: 400 }
    );
  }

  const patch = {
    ...parsed.data,
    allergens: parsed.data.allergens?.map((a) => a.toLowerCase()),
  };

  const updated = await updateUserProfile(user.id, patch);
  if (!updated) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  return NextResponse.json({ user: updated });
}
