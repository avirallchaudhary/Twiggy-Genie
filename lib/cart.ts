import { getDishById, getRestaurantById } from "./data.ts";
import { checkBudget, checkDishAllowed } from "./guardrails.ts";
import { evaluateOrderValidation, type ValidationCheckItem } from "./orders.ts";
import { clearCart, getCart, saveCart } from "./store.ts";
import type { Cart, UserProfile } from "./types.ts";

export const MAX_CART_ITEM_QUANTITY = 50;

export interface CartActionResult {
  ok: boolean;
  cart?: Cart;
  warning?: string | null;
  requiresReconfirm?: boolean;
  validationChecks?: ValidationCheckItem[];
  blockedError?: string | null;
  error?: string;
}

function recalcSubtotal(cart: Cart): Cart {
  const subtotal = cart.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  return {
    ...cart,
    subtotal,
    updatedAt: new Date().toISOString(),
  };
}

export async function addToCart(
  user: UserProfile,
  dishId: string,
  quantity = 1
): Promise<CartActionResult> {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, error: "Quantity must be a positive whole number." };
  }
  if (quantity > MAX_CART_ITEM_QUANTITY) {
    return {
      ok: false,
      error: `Quantity cannot exceed ${MAX_CART_ITEM_QUANTITY} per dish.`,
    };
  }

  const dish = getDishById(dishId);
  if (!dish) {
    return { ok: false, error: `Dish ${dishId} not found.` };
  }

  const restaurant = getRestaurantById(dish.restaurant_id);
  if (!restaurant) {
    return { ok: false, error: `Restaurant ${dish.restaurant_id} not found.` };
  }
  if (!restaurant.is_open) {
    return {
      ok: false,
      error: `${restaurant.name} is currently closed and cannot take orders.`,
    };
  }

  const guardrail = checkDishAllowed(dish, user);
  if (!guardrail.allowed) {
    return { ok: false, error: guardrail.reason };
  }

  const current = await getCart(user.id);
  if (
    current.restaurantId &&
    current.items.length > 0 &&
    current.restaurantId !== restaurant.id
  ) {
    return {
      ok: false,
      error: `Your cart has items from ${current.restaurantName}. Clear your cart before adding items from ${restaurant.name}.`,
    };
  }

  const nextItems = [...current.items];
  const existingIndex = nextItems.findIndex((i) => i.dishId === dish.id);
  if (existingIndex >= 0) {
    const nextQty = nextItems[existingIndex].quantity + quantity;
    if (nextQty > MAX_CART_ITEM_QUANTITY) {
      return {
        ok: false,
        error: `Quantity cannot exceed ${MAX_CART_ITEM_QUANTITY} per dish.`,
      };
    }
    nextItems[existingIndex] = {
      ...nextItems[existingIndex],
      quantity: nextQty,
    };
  } else {
    nextItems.push({
      dishId: dish.id,
      dishName: dish.name,
      price: dish.price,
      quantity,
    });
  }

  const updated = await saveCart(
    recalcSubtotal({
      ...current,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      items: nextItems,
    })
  );

  const budget = checkBudget(updated.subtotal, user.budget);
  return {
    ok: true,
    cart: updated,
    warning: budget.warning,
    requiresReconfirm: budget.requiresReconfirm,
  };
}

export async function removeFromCart(
  user: UserProfile,
  dishId: string
): Promise<CartActionResult> {
  const current = await getCart(user.id);
  const nextItems = current.items.filter((i) => i.dishId !== dishId);
  const isEmpty = nextItems.length === 0;

  const updated = await saveCart(
    recalcSubtotal({
      ...current,
      restaurantId: isEmpty ? null : current.restaurantId,
      restaurantName: isEmpty ? null : current.restaurantName,
      items: nextItems,
    })
  );

  const budget = checkBudget(updated.subtotal, user.budget);
  return {
    ok: true,
    cart: updated,
    warning: budget.warning,
    requiresReconfirm: budget.requiresReconfirm,
  };
}

export async function updateCartQuantity(
  user: UserProfile,
  dishId: string,
  quantity: number
): Promise<CartActionResult> {
  if (!Number.isInteger(quantity)) {
    return { ok: false, error: "Quantity must be a whole number." };
  }
  if (quantity > MAX_CART_ITEM_QUANTITY) {
    return {
      ok: false,
      error: `Quantity cannot exceed ${MAX_CART_ITEM_QUANTITY} per dish.`,
    };
  }
  if (quantity <= 0) {
    return removeFromCart(user, dishId);
  }

  const current = await getCart(user.id);
  const idx = current.items.findIndex((i) => i.dishId === dishId);
  if (idx < 0) {
    return { ok: false, error: `Dish ${dishId} is not in your cart.` };
  }

  const dish = getDishById(dishId);
  if (!dish) {
    return { ok: false, error: `Dish ${dishId} not found.` };
  }
  const guardrail = checkDishAllowed(dish, user);
  if (!guardrail.allowed) {
    return { ok: false, error: guardrail.reason };
  }

  const nextItems = [...current.items];
  nextItems[idx] = { ...nextItems[idx], quantity };

  const updated = await saveCart(
    recalcSubtotal({
      ...current,
      items: nextItems,
    })
  );

  const budget = checkBudget(updated.subtotal, user.budget);
  return {
    ok: true,
    cart: updated,
    warning: budget.warning,
    requiresReconfirm: budget.requiresReconfirm,
  };
}

export async function clearUserCart(userId: string): Promise<Cart> {
  return clearCart(userId);
}

export async function viewCart(user: UserProfile): Promise<CartActionResult> {
  const cart = await getCart(user.id);
  const budget = checkBudget(cart.subtotal, user.budget);
  const validation = evaluateOrderValidation(cart, user);
  return {
    ok: true,
    cart,
    warning: budget.warning,
    requiresReconfirm: budget.requiresReconfirm,
    validationChecks: validation.checks,
    blockedError: validation.firstError,
  };
}
