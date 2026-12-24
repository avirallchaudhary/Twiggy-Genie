import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { listUserConversations } from "@/lib/chat-store";

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const conversations = await listUserConversations(user.id);
  return NextResponse.json({ conversations });
}
