import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser, signToken, verifyToken } from "@/lib/auth";
import {
  addGroupItem,
  createGroupOrder,
  getGroupOrderView,
  joinGroupOrder,
  placeGroupOrder,
  previewGroupOrder,
  revokeGroupOrder,
  updateGroupItemQuantity,
} from "@/lib/group-orders";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";

const PARTICIPANT_COOKIE = "twiggy_group_part";

function extractParticipantId(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === PARTICIPANT_COOKIE) {
      const token = decodeURIComponent(rest.join("=").trim());
      const verified = verifyToken(token);
      return verified?.userId ?? null;
    }
  }
  return null;
}

const groupActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    restaurantId: z.string().min(1),
  }),
  z.object({
    action: z.literal("join"),
    shareToken: z.string().min(10),
    name: z.string().trim().min(1).max(60),
    diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
    allergens: z.array(z.string().trim().min(1)).default([]),
  }),
  z.object({
    action: z.literal("add_item"),
    shareToken: z.string().min(10),
    dishId: z.string().min(1),
    quantity: z.number().int().min(1).max(50).default(1),
  }),
  z.object({
    action: z.literal("update_item"),
    shareToken: z.string().min(10),
    itemId: z.string().min(1),
    quantity: z.number().int().min(0).max(50),
  }),
  z.object({
    action: z.literal("preview"),
    shareToken: z.string().min(10),
  }),
  z.object({
    action: z.literal("place"),
    shareToken: z.string().min(10),
    confirmationId: z.string().min(1),
    reconfirmOverLimit: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("revoke"),
    shareToken: z.string().min(10),
  }),
]);

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`group:get:${ip}`, 120, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const shareToken = searchParams.get("token")?.trim() ?? "";
  if (!shareToken) {
    return NextResponse.json({ error: "Missing group token." }, { status: 400 });
  }

  const view = await getGroupOrderView(shareToken);
  if (!view.ok) {
    return NextResponse.json({ error: view.error }, { status: 404 });
  }

  const user = await getAuthenticatedUser(request);
  const partId = extractParticipantId(request);
  const hostParticipant = user
    ? view.group.participants.find((p) => p.userId === user.id)
    : undefined;
  const activeParticipantId = partId ?? hostParticipant?.id ?? null;

  return NextResponse.json({
    group: {
      id: view.group.id,
      restaurantId: view.group.restaurantId,
      restaurantName: view.group.restaurantName,
      status: view.group.status,
      placedOrderId: view.group.placedOrderId,
      expiresAt: view.group.expiresAt,
      participants: view.group.participants.map((p) => ({
        id: p.id,
        name: p.name,
        diet: p.diet,
        allergens: p.allergens,
      })),
      items: view.group.items,
    },
    subtotal: view.subtotal,
    isHost: Boolean(user && view.group.hostUserId === user.id),
    activeParticipantId,
  });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = await consumeRateLimit(`group:post:${ip}`, 60, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = groupActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid group order request." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const user = await getAuthenticatedUser(request);

  if (data.action === "create") {
    if (!user) {
      return NextResponse.json({ error: "Sign in to create a group order." }, { status: 401 });
    }
    const created = await createGroupOrder(user, data.restaurantId);
    if (!created.ok) {
      return NextResponse.json({ error: created.error }, { status: 400 });
    }
    const res = NextResponse.json({
      shareToken: created.shareToken,
      groupId: created.group.id,
      restaurantName: created.group.restaurantName,
      expiresAt: created.group.expiresAt,
    });
    res.cookies.set(PARTICIPANT_COOKIE, signToken(created.hostParticipantId), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 2 * 60 * 60,
    });
    return res;
  }

  if (data.action === "join") {
    const joined = await joinGroupOrder(data.shareToken, {
      name: data.name,
      diet: data.diet,
      allergens: data.allergens,
      userId: user?.id,
    });
    if (!joined.ok) {
      return NextResponse.json({ error: joined.error }, { status: 400 });
    }
    const res = NextResponse.json({
      participantId: joined.participant.id,
      participant: {
        id: joined.participant.id,
        name: joined.participant.name,
        diet: joined.participant.diet,
        allergens: joined.participant.allergens,
      },
    });
    res.cookies.set(PARTICIPANT_COOKIE, signToken(joined.participant.id), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 2 * 60 * 60,
    });
    return res;
  }

  if (data.action === "add_item") {
    const partId = extractParticipantId(request);
    if (!partId) {
      return NextResponse.json({ error: "Join the group first." }, { status: 401 });
    }
    const added = await addGroupItem(
      data.shareToken,
      partId,
      data.dishId,
      data.quantity
    );
    if (!added.ok) {
      return NextResponse.json({ error: added.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  if (data.action === "update_item") {
    const partId = extractParticipantId(request);
    if (!partId) {
      return NextResponse.json({ error: "Join the group first." }, { status: 401 });
    }
    const updated = await updateGroupItemQuantity(
      data.shareToken,
      partId,
      data.itemId,
      data.quantity
    );
    if (!updated.ok) {
      return NextResponse.json({ error: updated.error }, { status: 403 });
    }
    return NextResponse.json({ ok: true });
  }

  if (!user) {
    return NextResponse.json({ error: "Host authentication required." }, { status: 401 });
  }

  if (data.action === "preview") {
    const prev = await previewGroupOrder(data.shareToken, user);
    if (!prev.ok) {
      return NextResponse.json({ error: prev.error }, { status: 403 });
    }
    return NextResponse.json(prev);
  }

  if (data.action === "place") {
    const placed = await placeGroupOrder(
      data.shareToken,
      user,
      data.confirmationId,
      Boolean(data.reconfirmOverLimit)
    );
    if (!placed.ok) {
      return NextResponse.json({ error: placed.error }, { status: 400 });
    }
    return NextResponse.json({ order: placed.order });
  }

  const revoked = await revokeGroupOrder(data.shareToken, user);
  if (!revoked.ok) {
    return NextResponse.json({ error: revoked.error }, { status: 403 });
  }
  return NextResponse.json({ ok: true });
}
