import { NextResponse } from "next/server";
import { handleDemoAuthRequest } from "@/lib/demo-auth";

export async function POST(request: Request) {
  const result = await handleDemoAuthRequest(request);
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });

  if (result.cookieToken) {
    response.cookies.set("twiggy_session", result.cookieToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60,
    });
  }

  return response;
}
