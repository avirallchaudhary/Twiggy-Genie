import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  addToCart,
  clearUserCart,
  removeFromCart,
  updateCartQuantity,
  viewCart,
} from "@/lib/cart";

const cartActionSchema = z.object({
  action: z.enum(["add", "update", "remove", "clear"]),
  dishId: z.string().min(1).optional(),
  quantity: z.number().int().max(50).optional(),
});

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const result = await viewCart(user);
  return NextResponse.json({
    cart: result.cart,
    warning: result.warning ?? null,
    requiresReconfirm: Boolean(result.requiresReconfirm),
    validationChecks: result.validationChecks ?? [],
    blockedError: result.blockedError ?? null,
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

  const parsed = cartActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid cart request." },
      { status: 400 }
    );
  }

  const { action, dishId, quantity } = parsed.data;

  if (action === "clear") {
    const cart = await clearUserCart(user.id);
    return NextResponse.json({ cart, warning: null, requiresReconfirm: false });
  }

  if (!dishId) {
    return NextResponse.json(
      { error: "dishId is required for this action." },
      { status: 400 }
    );
  }

  const result =
    action === "add"
      ? await addToCart(user, dishId, quantity ?? 1)
      : action === "update"
        ? await updateCartQuantity(user, dishId, quantity ?? 1)
        : await removeFromCart(user, dishId);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "Cart action failed." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    cart: result.cart,
    warning: result.warning ?? null,
    requiresReconfirm: Boolean(result.requiresReconfirm),
  });
}
