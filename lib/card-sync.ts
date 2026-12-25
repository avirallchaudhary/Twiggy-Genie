export interface CanonicalDishCard {
  id: string;
  name: string;
  price: number;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  allergens: string[];
  spice_level?: number;
  prep_minutes: number;
  rating: number;
  eta_minutes?: number;
  not_orderable: boolean;
  reason: string | null;
  over_budget_note?: string | null;
}

export interface CanonicalMenuRecord {
  restaurant_id: string;
  restaurant_name: string;
  cuisine?: string;
  rating?: number;
  eta_minutes?: number;
  is_open?: boolean;
  dishes: CanonicalDishCard[];
}

export interface ReconciledCardsPayload {
  tool: "search_restaurants" | "get_menu";
  data: Record<string, unknown>;
}

/**
 * Reconciles the final assistant reply text with the canonical tool outputs
 * collected during the turn so rendered dish cards always match the exact
 * canonical dish(es) returned by tools and referenced in the response.
 */
export function reconcileTurnCards(
  replyText: string,
  turnMenus: CanonicalMenuRecord[],
  turnRestaurants: Array<Record<string, unknown>>,
  activeBudget: number
): ReconciledCardsPayload | null {
  const lowerReply = replyText.toLowerCase();

  // Build deduplicated canonical dish entries paired with their source menu.
  const entries: Array<{
    dish: CanonicalDishCard;
    menu: CanonicalMenuRecord;
    normName: string;
  }> = [];
  const seenDishIds = new Set<string>();

  for (const menu of turnMenus) {
    for (const dish of menu.dishes) {
      if (dish.not_orderable || seenDishIds.has(dish.id)) continue;
      seenDishIds.add(dish.id);
      entries.push({
        dish,
        menu,
        normName: dish.name.trim().toLowerCase(),
      });
    }
  }

  // Match longest dish names first so specific variants win over shorter substrings.
  const sortedByLen = [...entries].sort(
    (a, b) => b.normName.length - a.normName.length
  );

  const matched: Array<{
    dish: CanonicalDishCard;
    menu: CanonicalMenuRecord;
    index: number;
  }> = [];
  const occupiedRanges: Array<[number, number]> = [];

  for (const entry of sortedByLen) {
    if (!entry.normName) continue;
    let searchFrom = 0;
    while (searchFrom < lowerReply.length) {
      const idx = lowerReply.indexOf(entry.normName, searchFrom);
      if (idx === -1) break;
      const end = idx + entry.normName.length;
      const overlaps = occupiedRanges.some(
        ([s, e]) => idx < e && end > s
      );
      if (!overlaps) {
        occupiedRanges.push([idx, end]);
        matched.push({ dish: entry.dish, menu: entry.menu, index: idx });
        break;
      }
      searchFrom = end;
    }
  }

  if (matched.length > 0) {
    matched.sort((a, b) => a.index - b.index);
    const primaryMenu = matched[0].menu;
    const sameRestaurant = matched.every(
      (m) => m.menu.restaurant_id === primaryMenu.restaurant_id
    );
    const dishes = matched.map((m) => ({
      ...m.dish,
      over_budget_note:
        m.dish.price > activeBudget
          ? `Over Rs ${activeBudget} budget (Rs ${m.dish.price})`
          : m.dish.over_budget_note ?? null,
    }));

    return {
      tool: "get_menu",
      data: sameRestaurant
        ? {
            restaurant_id: primaryMenu.restaurant_id,
            restaurant_name: primaryMenu.restaurant_name,
            cuisine: primaryMenu.cuisine,
            rating: primaryMenu.rating,
            eta_minutes: primaryMenu.eta_minutes,
            is_open: primaryMenu.is_open,
            applied_max_price: activeBudget,
            dishes,
          }
        : {
            applied_max_price: activeBudget,
            dishes,
          },
    };
  }

  // No specific dish name matched; check if a fetched restaurant name was named.
  for (let i = turnMenus.length - 1; i >= 0; i--) {
    const menu = turnMenus[i];
    if (
      menu.dishes.some((d) => !d.not_orderable) &&
      lowerReply.includes(menu.restaurant_name.trim().toLowerCase())
    ) {
      return {
        tool: "get_menu",
        data: {
          restaurant_id: menu.restaurant_id,
          restaurant_name: menu.restaurant_name,
          cuisine: menu.cuisine,
          rating: menu.rating,
          eta_minutes: menu.eta_minutes,
          is_open: menu.is_open,
          applied_max_price: activeBudget,
          dishes: menu.dishes.filter((d) => !d.not_orderable),
        },
      };
    }
  }

  // If the reply appears to refuse/report no availability, never show leftover dish cards.
  if (
    /\b(no\s+(?:matching\s+)?(?:dishes|restaurants|options)|not\s+available|couldn't\s+find|could\s+not\s+find|nahi\s+mil[aei]|available\s+nahi)\b/i.test(
      replyText
    )
  ) {
    return null;
  }

  // Fallback to restaurant discovery cards if restaurants were returned in this turn.
  if (turnRestaurants.length > 0 && turnMenus.length === 0) {
    return {
      tool: "search_restaurants",
      data: { restaurants: turnRestaurants },
    };
  }

  return null;
}
