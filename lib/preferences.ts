import { getDishById, getRestaurantById } from "./data.ts";
import { checkDishAllowed } from "./guardrails.ts";
import { computeSimulatedStatus } from "./orders.ts";
import { listOrders } from "./store.ts";
import type { UserProfile } from "./types.ts";

export interface UsualRecommendation {
  available: boolean;
  disabled?: boolean;
  dishId?: string;
  dishName?: string;
  restaurantId?: string;
  restaurantName?: string;
  orderCount?: number;
  message: string;
}

const globalForPrefs = globalThis as typeof globalThis & {
  __twiggyDisabledPrefs?: Set<string>;
};

function getDisabledSet(): Set<string> {
  if (!globalForPrefs.__twiggyDisabledPrefs) {
    globalForPrefs.__twiggyDisabledPrefs = new Set();
  }
  return globalForPrefs.__twiggyDisabledPrefs;
}

export function setPreferenceMemoryEnabled(
  userId: string,
  enabled: boolean
): void {
  const set = getDisabledSet();
  if (enabled) set.delete(userId);
  else set.add(userId);
}

export function isPreferenceMemoryEnabled(userId: string): boolean {
  return !getDisabledSet().has(userId);
}

/**
 * Derives a "Your usual" recommendation strictly from the user's non-cancelled
 * order history, re-checking current diet, allergen, and open-restaurant rules.
 */
export async function getUsualRecommendation(
  user: UserProfile
): Promise<UsualRecommendation> {
  if (!isPreferenceMemoryEnabled(user.id)) {
    return {
      available: false,
      disabled: true,
      message: "Preference-based recommendations are currently disabled.",
    };
  }

  const orders = (await listOrders(user.id)).filter(
    (o) => computeSimulatedStatus(o) !== "CANCELLED"
  );

  if (orders.length < 2) {
    return {
      available: false,
      message:
        "You don't have enough order history yet for a usual recommendation.",
    };
  }

  const counts = new Map<
    string,
    { dishId: string; dishName: string; restaurantId: string; restaurantName: string; count: number }
  >();

  for (const order of orders) {
    for (const item of order.items) {
      const key = `${order.restaurantId}|${item.dishId}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, {
          dishId: item.dishId,
          dishName: item.dishName,
          restaurantId: order.restaurantId,
          restaurantName: order.restaurantName,
          count: 1,
        });
      }
    }
  }

  const repeated = Array.from(counts.values())
    .filter((entry) => entry.count >= 2)
    .sort((a, b) => b.count - a.count);

  for (const candidate of repeated) {
    const dish = getDishById(candidate.dishId);
    const restaurant = getRestaurantById(candidate.restaurantId);
    if (!dish || !restaurant || !restaurant.is_open) continue;
    const allowed = checkDishAllowed(dish, user);
    if (!allowed.allowed) continue;

    const timesWord = candidate.count === 2 ? "twice" : `${candidate.count} times`;
    return {
      available: true,
      dishId: candidate.dishId,
      dishName: candidate.dishName,
      restaurantId: candidate.restaurantId,
      restaurantName: candidate.restaurantName,
      orderCount: candidate.count,
      message: `You've ordered ${candidate.dishName} from ${candidate.restaurantName} ${timesWord}. Want to order it again?`,
    };
  }

  return {
    available: false,
    message:
      "You don't have enough order history yet for a usual recommendation.",
  };
}
