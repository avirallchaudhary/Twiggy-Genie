import { NextResponse } from "next/server";
import { revokeSessionFromRequest } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    await revokeSessionFromRequest(request);
  } catch {
    return NextResponse.json(
      { error: "Unable to revoke session." },
      { status: 500 }
    );
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("twiggy_session", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  return response;
}
