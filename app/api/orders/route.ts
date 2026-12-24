import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  cancelOrder,
  computeSimulatedStatus,
  placeOrder,
  previewOrder,
  trackOrder,
} from "@/lib/orders";
import { listOrders } from "@/lib/store";

const orderActionSchema = z.object({
  action: z.enum(["preview", "place", "track", "cancel"]),
  confirmationId: z.string().optional(),
  reconfirmOverLimit: z.boolean().optional(),
  orderId: z.string().optional(),
});

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const orders = (await listOrders(user.id)).map((o) => ({
    ...o,
    status: computeSimulatedStatus(o),
  }));
  return NextResponse.json({ orders });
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

  const parsed = orderActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid order request." },
      { status: 400 }
    );
  }

  const { action, confirmationId, reconfirmOverLimit, orderId } = parsed.data;

  if (action === "preview") {
    const preview = await previewOrder(user);
    if (!preview.ok) {
      return NextResponse.json(
        {
          error: preview.error ?? "Preview failed.",
          validationChecks: preview.validationChecks,
          restaurantName: preview.restaurantName,
          items: preview.items,
          totalAmount: preview.totalAmount,
        },
        { status: 400 }
      );
    }
    return NextResponse.json(preview);
  }

  if (action === "place") {
    const placed = await placeOrder(
      user,
      confirmationId ?? "",
      Boolean(reconfirmOverLimit)
    );
    if (!placed.ok) {
      return NextResponse.json(
        { error: placed.error ?? "Could not place order." },
        { status: 400 }
      );
    }
    return NextResponse.json({ order: placed.order });
  }

  if (!orderId) {
    return NextResponse.json(
      { error: "orderId is required." },
      { status: 400 }
    );
  }

  const result =
    action === "track"
      ? await trackOrder(user.id, orderId)
      : await cancelOrder(user.id, orderId);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "Order action failed." },
      { status: 400 }
    );
  }

  return NextResponse.json({ order: result.order });
}
