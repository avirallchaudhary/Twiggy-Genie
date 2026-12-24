import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getCart } from "@/lib/store";

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json(
      { user: null, cart: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const cart = await getCart(user.id);
  return NextResponse.json(
    { user, cart },
    { headers: { "Cache-Control": "no-store" } }
  );
}
