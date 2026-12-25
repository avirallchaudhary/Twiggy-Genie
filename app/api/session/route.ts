import { NextResponse } from "next/server";
import { buildSessionPayload } from "@/lib/session-handler";

export async function GET(request: Request) {
  const payload = await buildSessionPayload(request);
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
