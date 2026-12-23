import crypto from "node:crypto";
import { getDishById, getRestaurantById } from "./data.ts";
import { checkBudget, checkDishAllowed } from "./guardrails.ts";
import {
  deleteConfirmation,
  getCart,
  getConfirmation,
  getOrder,
  placeOrderTransaction,
  saveConfirmation,
  updateOrderStatus,
} from "./store.ts";
import type {
  Cart,
  Confirmation,
  Order,
  OrderStatus,
  UserProfile,
} from "./types.ts";

const CONFIRMATION_TTL_MS = 10 * 60 * 1000;

export function hashCart(cart: Cart): string {
  const normalized = cart.items
    .slice()
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((i) => `${i.dishId}:${i.quantity}:${i.price}`)
    .join("|");
  const payload = `${cart.restaurantId ?? ""}|${normalized}`;
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export interface PreviewOrderResult {
  ok: boolean;
  confirmationId?: string;
  expiresAt?: string;
  restaurantName?: string | null;
  items?: Cart["items"];
  totalAmount?: number;
  requiresReconfirm?: boolean;
  warning?: string | null;
  error?: string;
}

export async function previewOrder(
  user: UserProfile
): Promise<PreviewOrderResult> {
  const cart = await getCart(user.id);
  if (!cart.restaurantId || cart.items.length === 0) {
    return { ok: false, error: "Your cart is empty." };
  }

  const restaurant = getRestaurantById(cart.restaurantId);
  if (!restaurant || !restaurant.is_open) {
    return {
      ok: false,
      error: `${cart.restaurantName ?? "This restaurant"} is closed and cannot take orders.`,
    };
  }

  // Re-check guardrails and authoritative prices at preview time.
  for (const item of cart.items) {
    const dish = getDishById(item.dishId);
    if (!dish) {
      return { ok: false, error: `Dish ${item.dishId} is no longer available.` };
    }
    if (dish.price !== item.price) {
      return {
        ok: false,
        error: `Price changed for ${dish.name}. Please re-add it to your cart.`,
      };
    }
    const check = checkDishAllowed(dish, user);
    if (!check.allowed) {
      return { ok: false, error: check.reason };
    }
  }

  const budget = checkBudget(cart.subtotal, user.budget);
  const now = Date.now();
  const confirmation: Confirmation = {
    id: `conf_${crypto.randomUUID()}`,
    userId: user.id,
    restaurantId: cart.restaurantId,
    cartHash: hashCart(cart),
    totalAmount: cart.subtotal,
    requiresReconfirm: budget.requiresReconfirm,
    expiresAt: new Date(now + CONFIRMATION_TTL_MS).toISOString(),
    createdAt: new Date(now).toISOString(),
  };

  await saveConfirmation(confirmation);

  return {
    ok: true,
    confirmationId: confirmation.id,
    expiresAt: confirmation.expiresAt,
    restaurantName: cart.restaurantName,
    items: cart.items,
    totalAmount: cart.subtotal,
    requiresReconfirm: budget.requiresReconfirm,
    warning: budget.warning,
  };
}

export interface PlaceOrderResult {
  ok: boolean;
  order?: Order;
  error?: string;
}

export async function placeOrder(
  user: UserProfile,
  confirmationId: string,
  reconfirmOverLimit = false
): Promise<PlaceOrderResult> {
  if (!confirmationId || !confirmationId.trim()) {
    return {
      ok: false,
      error: "A valid confirmationId from preview_order is required.",
    };
  }

  const conf = await getConfirmation(confirmationId.trim(), user.id);
  if (!conf) {
    return {
      ok: false,
      error: "Confirmation not found. Please run preview_order first.",
    };
  }

  if (Date.now() > Date.parse(conf.expiresAt)) {
    await deleteConfirmation(conf.id, user.id);
    return {
      ok: false,
      error: "Confirmation expired. Please run preview_order again.",
    };
  }

  const cart = await getCart(user.id);
  if (!cart.restaurantId || cart.items.length === 0) {
    return { ok: false, error: "Your cart is empty." };
  }

  if (hashCart(cart) !== conf.cartHash) {
    return {
      ok: false,
      error: "Cart changed after preview. Please run preview_order again.",
    };
  }

  const restaurant = getRestaurantById(cart.restaurantId);
  if (!restaurant || !restaurant.is_open) {
    return {
      ok: false,
      error: `${cart.restaurantName ?? "This restaurant"} is closed and cannot take orders.`,
    };
  }

  if (conf.requiresReconfirm && !reconfirmOverLimit) {
    return {
      ok: false,
      error: `Order total Rs ${conf.totalAmount} exceeds Rs 2000. Explicit re-confirmation is required.`,
    };
  }

  const order: Order = {
    id: `ord_${crypto.randomUUID()}`,
    userId: user.id,
    restaurantId: cart.restaurantId,
    restaurantName: cart.restaurantName ?? restaurant.name,
    items: cart.items.map((i) => ({ ...i })),
    totalAmount: cart.subtotal,
    status: "PLACED",
    placedAt: new Date().toISOString(),
    cancelledAt: null,
  };

  const committed = await placeOrderTransaction(order, conf.id);
  if (!committed) {
    return {
      ok: false,
      error: "Confirmation already used or expired. Please run preview_order again.",
    };
  }

  return { ok: true, order };
}

/**
 * Simulates order progress based on elapsed time since placement.
 */
export function computeSimulatedStatus(
  order: Order,
  nowMs = Date.now()
): OrderStatus {
  if (order.status === "CANCELLED") return "CANCELLED";

  const elapsedMinutes = (nowMs - Date.parse(order.placedAt)) / 60000;
  if (elapsedMinutes < 1) return "PLACED";
  if (elapsedMinutes < 3) return "ACCEPTED";
  if (elapsedMinutes < 8) return "PREPARING";
  if (elapsedMinutes < 15) return "OUT_FOR_DELIVERY";
  return "DELIVERED";
}

export async function trackOrder(
  userId: string,
  orderId: string,
  nowMs = Date.now()
): Promise<PlaceOrderResult> {
  const order = await getOrder(orderId, userId);
  if (!order) {
    return { ok: false, error: `Order ${orderId} not found.` };
  }

  const status = computeSimulatedStatus(order, nowMs);
  if (status !== order.status) {
    const updated = await updateOrderStatus(order.id, userId, status, null);
    return { ok: true, order: updated ?? { ...order, status } };
  }

  return { ok: true, order };
}

export async function cancelOrder(
  userId: string,
  orderId: string,
  nowMs = Date.now()
): Promise<PlaceOrderResult> {
  const order = await getOrder(orderId, userId);
  if (!order) {
    return { ok: false, error: `Order ${orderId} not found.` };
  }

  const currentStatus = computeSimulatedStatus(order, nowMs);
  if (currentStatus === "CANCELLED") {
    return { ok: false, error: "Order is already cancelled." };
  }
  if (currentStatus !== "PLACED" && currentStatus !== "ACCEPTED") {
    return {
      ok: false,
      error: `Cannot cancel order in ${currentStatus} status. Cancellation is only allowed in PLACED or ACCEPTED.`,
    };
  }

  const updated = await updateOrderStatus(
    order.id,
    userId,
    "CANCELLED",
    new Date(nowMs).toISOString()
  );
  return { ok: true, order: updated ?? { ...order, status: "CANCELLED" } };
}
