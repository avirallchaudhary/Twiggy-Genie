import { NextResponse } from "next/server";
import { handleEvalTokenRequest } from "@/lib/eval-token";

export async function POST(request: Request) {
  const result = await handleEvalTokenRequest(request);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });
}
