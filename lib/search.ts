import {
  getAllRestaurants,
  getDishesByRestaurant,
  getRestaurantById,
} from "./data.ts";
import { normalizeAllergen } from "./guardrails.ts";
import type { Dish, Restaurant } from "./types.ts";

interface LatLng {
  lat: number;
  lng: number;
}

// Fixed city-centre coordinates used to estimate delivery travel time.
const CITY_CENTERS: Record<string, LatLng> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  pune: { lat: 18.5204, lng: 73.8567 },
  chennai: { lat: 13.0827, lng: 80.2707 },
};

/**
 * Estimates travel minutes from a restaurant to the city centre.
 * Uses a flat-earth km approximation (~111 km per degree of latitude)
 * at ~20 km/h (3 min/km) plus a 5-minute rider pickup buffer, minimum 8 min.
 */
export function estimateTravelMinutes(restaurant: Restaurant): number {
  const center = CITY_CENTERS[restaurant.city.toLowerCase()];
  if (!center) return 15;

  const latKm = (restaurant.lat - center.lat) * 111;
  const lngKm =
    (restaurant.lng - center.lng) *
    111 *
    Math.cos((center.lat * Math.PI) / 180);
  const distanceKm = Math.hypot(latKm, lngKm);
  return Math.max(8, Math.round(distanceKm * 3 + 5));
}

export interface SearchRestaurantsInput {
  city?: string;
  cuisine?: string;
  vegOnly?: boolean;
  jainFriendly?: boolean;
  maxPriceBand?: number;
  minRating?: number;
  openOnly?: boolean;
  query?: string;
}

function isJainQueryText(query?: string): boolean {
  if (!query) return false;
  return /^jain(?:\s+(?:food|khana|dishes?|menu|options?|friendly))?$/i.test(
    query.trim()
  );
}

export interface RestaurantSearchResult extends Restaurant {
  estimatedTravelMinutes: number;
}

export function searchRestaurants(
  filters: SearchRestaurantsInput = {}
): RestaurantSearchResult[] {
  const restaurants = getAllRestaurants();
  const cityLower = filters.city?.trim().toLowerCase();
  const cuisineLower = filters.cuisine?.trim().toLowerCase();
  const queryLower = filters.query?.trim().toLowerCase();

  return restaurants
    .filter((r) => {
      if (cityLower && r.city.toLowerCase() !== cityLower) return false;
      if (filters.openOnly && !r.is_open) return false;
      if (
        filters.maxPriceBand !== undefined &&
        r.price_band > filters.maxPriceBand
      ) {
        return false;
      }
      if (filters.minRating !== undefined && r.rating < filters.minRating) {
        return false;
      }

      const dishes = getDishesByRestaurant(r.id);
      const effectiveJain =
        Boolean(filters.jainFriendly) || isJainQueryText(queryLower);

      if (filters.vegOnly && !dishes.some((d) => d.veg_type === "veg")) {
        return false;
      }

      if (
        effectiveJain &&
        !dishes.some((d) => d.veg_type === "veg" && d.jain_friendly)
      ) {
        return false;
      }

      if (cuisineLower) {
        const cuisineMatches = dishMatchesCuisineFilter(
          "",
          r.cuisine,
          cuisineLower
        );
        const dishMatches = dishes.some(
          (d) =>
            dishMatchesCuisineFilter(d.name, r.cuisine, cuisineLower) &&
            (!filters.vegOnly || d.veg_type === "veg") &&
            (!effectiveJain || (d.veg_type === "veg" && d.jain_friendly))
        );
        if (!cuisineMatches && !dishMatches) return false;
      }

      if (queryLower && !isJainQueryText(queryLower)) {
        const haystack = `${r.name} ${r.cuisine} ${r.city}`.toLowerCase();
        const synonyms = QUERY_SYNONYMS[queryLower] ?? [];
        const dishMatches = dishes.some((d) => {
          const dLower = d.name.toLowerCase();
          return (
            dLower.includes(queryLower) ||
            synonyms.some((s) => dLower.includes(s))
          );
        });
        if (!haystack.includes(queryLower) && !dishMatches) return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
      return b.rating - a.rating;
    })
    .map((r) => ({
      ...r,
      estimatedTravelMinutes: estimateTravelMinutes(r),
    }));
}

export interface MenuDish extends Dish {
  deliveryEtaMinutes: number;
}

export interface RestaurantMenuResult {
  restaurant: Restaurant;
  travelMinutes: number;
  dishes: MenuDish[];
}

export function getMenu(
  restaurantId: string,
  options: { vegOnly?: boolean; jainOnly?: boolean; maxPrice?: number } = {}
): RestaurantMenuResult | null {
  const restaurant = getRestaurantById(restaurantId);
  if (!restaurant) return null;

  const travelMinutes = estimateTravelMinutes(restaurant);
  const filtered = getDishesByRestaurant(restaurantId).filter((d) => {
    if (options.vegOnly && d.veg_type !== "veg") return false;
    if (options.jainOnly && (!d.jain_friendly || d.veg_type !== "veg")) {
      return false;
    }
    if (options.maxPrice !== undefined && d.price > options.maxPrice) {
      return false;
    }
    return true;
  });

  // Dedupe by exact dish name within a menu (cheapest first), then collapse
  // redundant "(Regular)" variants that share the exact same base name and price.
  const cheapestByName = new Map<string, Dish>();
  for (const dish of filtered) {
    const key = dish.name.trim().toLowerCase();
    const existing = cheapestByName.get(key);
    if (
      !existing ||
      dish.price < existing.price ||
      (dish.price === existing.price && dish.rating > existing.rating)
    ) {
      cheapestByName.set(key, dish);
    }
  }

  const deduped = collapseRedundantRegularVariants(
    Array.from(cheapestByName.values())
  );
  if (options.maxPrice !== undefined) {
    deduped.sort((a, b) => a.price - b.price);
  }

  const dishes = deduped.map((d) => ({
    ...d,
    deliveryEtaMinutes: d.prep_minutes + travelMinutes,
  }));

  return { restaurant, travelMinutes, dishes };
}

export { isSupportedCity, SUPPORTED_CITIES } from "./cities.ts";

export type SearchSortOption =
  | "relevance"
  | "price_asc"
  | "price_desc"
  | "rating_desc"
  | "eta_asc";

export interface SearchDishesInput {
  city?: string;
  query?: string;
  cuisine?: string;
  restaurantId?: string;
  maxPrice?: number;
  vegType?: "veg" | "egg" | "nonveg";
  jainFriendly?: boolean;
  minRating?: number;
  openOnly?: boolean;
  maxSpiceLevel?: number;
  excludeAllergens?: string[];
  maxEtaMinutes?: number;
  sort?: SearchSortOption;
}

export interface DishSearchResult extends MenuDish {
  restaurantName: string;
  restaurantCuisine: string;
  restaurantRating: number;
  isOpen: boolean;
  matchReason?: "dish" | "restaurant";
  relevanceScore?: number;
}

const CUISINE_DISH_KEYWORDS: Record<string, string[]> = {
  biryani: ["biryani", "pulao"],
  healthy: ["salad", "quinoa", "bowl", "soup", "khichdi", "oats"],
  seafood: ["fish", "prawn", "crab", "seafood"],
  desserts: [
    "gulab",
    "jamun",
    "rasmalai",
    "brownie",
    "chikki",
    "halwa",
    "kheer",
    "cake",
    "custard",
    "sweet",
  ],
  "south indian": ["dosa", "idli", "vada", "upma", "uttapam", "pongal", "lemon rice"],
  chinese: ["noodle", "manchurian", "fried rice", "momos", "chilli", "spring roll"],
  "street food": ["chaat", "puri", "samosa", "vada pav", "pav bhaji", "dabeli", "kathi"],
  "north indian": ["paneer", "butter", "naan", "roti", "dal", "chole", "paratha", "rogan josh"],
};

const QUERY_SYNONYMS: Record<string, string[]> = {
  sweet: CUISINE_DISH_KEYWORDS.desserts,
  sweets: CUISINE_DISH_KEYWORDS.desserts,
  mithai: CUISINE_DISH_KEYWORDS.desserts,
  dessert: CUISINE_DISH_KEYWORDS.desserts,
  desserts: CUISINE_DISH_KEYWORDS.desserts,
  biryani: ["biryani", "pulao"],
  salad: ["salad", "quinoa", "bowl"],
  healthy: CUISINE_DISH_KEYWORDS.healthy,
  seafood: CUISINE_DISH_KEYWORDS.seafood,
};

const FOOD_QUERY_TERMS = new Set<string>([
  ...Object.keys(CUISINE_DISH_KEYWORDS),
  ...Object.keys(QUERY_SYNONYMS),
  "dosa",
  "idli",
  "paneer",
  "chicken",
  "pizza",
  "coffee",
  "noodles",
  "momos",
  "samosa",
  "chaat",
  "fish",
  "prawn",
]);

function dishMatchesCuisineFilter(
  dishName: string,
  restaurantCuisine: string,
  cuisineLower: string
): boolean {
  if (restaurantCuisine.toLowerCase().includes(cuisineLower)) return true;
  const keywords = CUISINE_DISH_KEYWORDS[cuisineLower];
  if (!keywords) return false;
  const lower = dishName.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

function computeRelevance(
  dish: Dish,
  restaurant: Restaurant,
  queryLower: string
): { score: number; reason: "dish" | "restaurant" } | null {
  const dishLower = dish.name.toLowerCase();
  if (dishLower === queryLower) {
    return { score: 5, reason: "dish" };
  }
  if (dishLower.includes(queryLower)) {
    return { score: 4, reason: "dish" };
  }
  const synonyms = QUERY_SYNONYMS[queryLower];
  if (synonyms) {
    if (
      synonyms.some((s) => dishLower.includes(s)) ||
      (queryLower === "sweet" && restaurant.cuisine.toLowerCase() === "desserts")
    ) {
      return { score: 3, reason: "dish" };
    }
  }
  // Do not return unrelated dishes (e.g. desserts) for a specific food query
  // solely because the restaurant's name contains that food word.
  if (FOOD_QUERY_TERMS.has(queryLower)) {
    return null;
  }
  if (
    restaurant.name.toLowerCase().includes(queryLower) ||
    restaurant.cuisine.toLowerCase().includes(queryLower)
  ) {
    return { score: 2, reason: "restaurant" };
  }
  if (restaurant.description.toLowerCase().includes(queryLower)) {
    return { score: 1, reason: "restaurant" };
  }
  return null;
}

function normalizeBaseDishName(name: string): string {
  return name
    .replace(/\s*\((Regular|Large|Combo|Special|Small|Medium)\)\s*$/i, "")
    .trim()
    .toLowerCase();
}

function isRegularVariantName(name: string): boolean {
  return /\s*\(Regular\)\s*$/i.test(name.trim());
}

/**
 * Removes redundant "Dish (Regular)" entries when the same restaurant already
 * offers the exact same base "Dish" at the exact same price and veg_type.
 */
export function collapseRedundantRegularVariants(dishes: Dish[]): Dish[] {
  const baseByRestAndName = new Map<string, Dish[]>();
  for (const d of dishes) {
    if (!isRegularVariantName(d.name) && normalizeBaseDishName(d.name) === d.name.trim().toLowerCase()) {
      const key = `${d.restaurant_id}|${d.name.trim().toLowerCase()}`;
      const list = baseByRestAndName.get(key) ?? [];
      list.push(d);
      baseByRestAndName.set(key, list);
    }
  }

  return dishes.filter((d) => {
    if (!isRegularVariantName(d.name)) return true;
    const key = `${d.restaurant_id}|${normalizeBaseDishName(d.name)}`;
    const bases = baseByRestAndName.get(key);
    if (!bases) return true;
    return !bases.some((b) => b.price === d.price && b.veg_type === d.veg_type);
  });
}

const KNOWN_CATEGORIES = [
  "South Indian",
  "North Indian",
  "Chinese",
  "Street Food",
  "Desserts",
  "Biryani",
  "Healthy",
  "Seafood",
];

export function getCityCategorySummary(
  city: string
): Array<{ cuisine: string; dishCount: number }> {
  return KNOWN_CATEGORIES.map((cuisine) => ({
    cuisine,
    dishCount: searchDishes({ city, cuisine, openOnly: true }).length,
  }));
}

export function searchDishes(filters: SearchDishesInput = {}): DishSearchResult[] {
  const restaurants = getAllRestaurants();
  const restaurantMap = new Map(restaurants.map((r) => [r.id, r]));

  const cityLower = filters.city?.trim().toLowerCase();
  const queryLower = filters.query?.trim().toLowerCase();
  const cuisineLower = filters.cuisine?.trim().toLowerCase();
  const excluded = new Set(
    (filters.excludeAllergens ?? []).map(normalizeAllergen).filter(Boolean)
  );

  const raw: DishSearchResult[] = [];

  for (const r of restaurants) {
    if (filters.restaurantId && r.id !== filters.restaurantId) continue;
    if (cityLower && r.city.toLowerCase() !== cityLower) continue;
    if (filters.openOnly && !r.is_open) continue;

    const travelMinutes = estimateTravelMinutes(r);
    const dishes = getDishesByRestaurant(r.id);

    for (const d of dishes) {
      if (
        cuisineLower &&
        !dishMatchesCuisineFilter(d.name, r.cuisine, cuisineLower)
      ) {
        continue;
      }
      if (filters.maxPrice !== undefined && d.price > filters.maxPrice) continue;
      if (filters.vegType && d.veg_type !== filters.vegType) continue;
      if (filters.jainFriendly && (!d.jain_friendly || d.veg_type !== "veg")) continue;
      if (filters.minRating !== undefined && d.rating < filters.minRating) continue;
      if (filters.maxSpiceLevel !== undefined && d.spice_level > filters.maxSpiceLevel) {
        continue;
      }
      if (
        excluded.size > 0 &&
        d.allergens.some((a) => excluded.has(normalizeAllergen(a)))
      ) {
        continue;
      }
      const eta = d.prep_minutes + travelMinutes;
      if (filters.maxEtaMinutes !== undefined && eta > filters.maxEtaMinutes) {
        continue;
      }

      let matchReason: "dish" | "restaurant" | undefined;
      let relevanceScore: number | undefined;
      if (queryLower) {
        const rel = computeRelevance(d, r, queryLower);
        if (!rel) continue;
        matchReason = rel.reason;
        relevanceScore = rel.score;
      }

      raw.push({
        ...d,
        deliveryEtaMinutes: eta,
        restaurantName: r.name,
        restaurantCuisine: r.cuisine,
        restaurantRating: r.rating,
        isOpen: r.is_open,
        matchReason,
        relevanceScore,
      });
    }
  }

  // Dedupe same base dish within the same restaurant in search result lists
  // (keeping the cheapest/base option), while preserving restaurant variants
  // across different restaurants and full size variants on restaurant menus.
  const dedupedByRestAndName = new Map<string, DishSearchResult>();
  for (const item of raw) {
    const key = `${item.restaurant_id}|${normalizeBaseDishName(item.name)}`;
    const existing = dedupedByRestAndName.get(key);
    const itemIsBase = !isRegularVariantName(item.name);
    const existingIsReg = existing ? isRegularVariantName(existing.name) : false;
    if (
      !existing ||
      item.price < existing.price ||
      (item.price === existing.price &&
        ((itemIsBase && existingIsReg) ||
          (itemIsBase === existingIsReg && item.rating > existing.rating)))
    ) {
      dedupedByRestAndName.set(key, item);
    }
  }

  const results = Array.from(dedupedByRestAndName.values());
  const sortMode = filters.sort ?? "relevance";

  results.sort((a, b) => {
    if (sortMode === "price_asc") {
      return a.price - b.price || b.rating - a.rating;
    }
    if (sortMode === "price_desc") {
      return b.price - a.price || b.rating - a.rating;
    }
    if (sortMode === "rating_desc") {
      return b.rating - a.rating || a.price - b.price;
    }
    if (sortMode === "eta_asc") {
      return a.deliveryEtaMinutes - b.deliveryEtaMinutes || b.rating - a.rating;
    }

    const rA = restaurantMap.get(a.restaurant_id);
    const rB = restaurantMap.get(b.restaurant_id);
    if (rA?.is_open !== rB?.is_open) return rA?.is_open ? -1 : 1;
    const relDiff = (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
    if (relDiff !== 0) return relDiff;
    if (filters.maxPrice !== undefined) {
      return b.rating - a.rating || b.price - a.price;
    }
    return b.rating - a.rating;
  });

  return results;
}
