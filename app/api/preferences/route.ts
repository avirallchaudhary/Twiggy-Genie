import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  getUsualRecommendation,
  isPreferenceMemoryEnabled,
  setPreferenceMemoryEnabled,
} from "@/lib/preferences";

const prefSchema = z.object({
  action: z.enum(["enable", "disable", "clear"]),
});

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const recommendation = await getUsualRecommendation(user);
  return NextResponse.json({
    enabled: isPreferenceMemoryEnabled(user.id),
    recommendation,
  });
}

export async function POST(request: Request) {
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

  const parsed = prefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid preference action." }, { status: 400 });
  }

  setPreferenceMemoryEnabled(user.id, parsed.data.action === "enable");
  const recommendation = await getUsualRecommendation(user);
  return NextResponse.json({
    enabled: isPreferenceMemoryEnabled(user.id),
    recommendation,
  });
}
