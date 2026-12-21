import {
  getAllRestaurants,
  getDishesByRestaurant,
  getRestaurantById,
} from "./data.ts";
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
  maxPriceBand?: number;
  minRating?: number;
  openOnly?: boolean;
  query?: string;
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

      if (filters.vegOnly && !dishes.some((d) => d.veg_type === "veg")) {
        return false;
      }

      if (cuisineLower) {
        const cuisineMatches = r.cuisine.toLowerCase().includes(cuisineLower);
        const dishMatches = dishes.some(
          (d) =>
            d.name.toLowerCase().includes(cuisineLower) &&
            (!filters.vegOnly || d.veg_type === "veg")
        );
        if (!cuisineMatches && !dishMatches) return false;
      }

      if (queryLower) {
        const haystack = `${r.name} ${r.cuisine} ${r.city}`.toLowerCase();
        const dishMatches = dishes.some((d) =>
          d.name.toLowerCase().includes(queryLower)
        );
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
  options: { vegOnly?: boolean; maxPrice?: number } = {}
): RestaurantMenuResult | null {
  const restaurant = getRestaurantById(restaurantId);
  if (!restaurant) return null;

  const travelMinutes = estimateTravelMinutes(restaurant);
  const filtered = getDishesByRestaurant(restaurantId).filter((d) => {
    if (options.vegOnly && d.veg_type !== "veg") return false;
    if (options.maxPrice !== undefined && d.price > options.maxPrice) {
      return false;
    }
    return true;
  });

  // Dedupe by dish name within a menu, keeping the cheapest option.
  const cheapestByName = new Map<string, Dish>();
  for (const dish of filtered) {
    const key = dish.name.trim().toLowerCase();
    const existing = cheapestByName.get(key);
    if (!existing || dish.price < existing.price) {
      cheapestByName.set(key, dish);
    }
  }

  const deduped = Array.from(cheapestByName.values());
  if (options.maxPrice !== undefined) {
    deduped.sort((a, b) => a.price - b.price);
  }

  const dishes = deduped.map((d) => ({
    ...d,
    deliveryEtaMinutes: d.prep_minutes + travelMinutes,
  }));

  return { restaurant, travelMinutes, dishes };
}
