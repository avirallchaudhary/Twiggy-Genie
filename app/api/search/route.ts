import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  checkDishAllowed,
  hasAllergenConflict,
  sanitizeRestaurantDescription,
} from "@/lib/guardrails";
import {
  isSupportedCity,
  searchDishes,
  searchRestaurants,
  SUPPORTED_CITIES,
} from "@/lib/search";

function parseNumber(val: string | null): number | undefined {
  if (!val) return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const user = await getAuthenticatedUser(request);

  const city = searchParams.get("city")?.trim() || user?.city || "Bengaluru";
  const query = searchParams.get("q")?.trim() || undefined;
  const cuisine = searchParams.get("cuisine")?.trim() || undefined;
  const restaurantId = searchParams.get("restaurantId")?.trim() || undefined;
  const maxPrice = parseNumber(searchParams.get("maxPrice"));
  const minRating = parseNumber(searchParams.get("minRating"));
  const maxSpiceLevel = parseNumber(searchParams.get("maxSpice"));
  const maxEtaMinutes = parseNumber(searchParams.get("maxEta"));
  const openOnly = searchParams.get("openOnly") === "true";
  const jainFriendly = searchParams.get("jain") === "true";
  const vegParam = searchParams.get("vegType");
  const vegType =
    vegParam === "veg" || vegParam === "egg" || vegParam === "nonveg"
      ? vegParam
      : undefined;
  const sortParam = searchParams.get("sort");
  const sort =
    sortParam === "price_asc" ||
    sortParam === "price_desc" ||
    sortParam === "rating_desc" ||
    sortParam === "eta_asc"
      ? sortParam
      : "relevance";

  const allergensParam = searchParams.get("excludeAllergens");
  const paramAllergens = allergensParam
    ? allergensParam.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  const excludeAllergens = Array.from(
    new Set([...(user?.allergens ?? []), ...paramAllergens])
  );

  if (!isSupportedCity(city)) {
    return NextResponse.json({
      city,
      supportedCity: false,
      supportedCities: SUPPORTED_CITIES,
      totalRestaurants: 0,
      totalDishes: 0,
      restaurants: [],
      dishes: [],
    });
  }

  const allRestaurants = searchRestaurants({
    city,
    cuisine,
    vegOnly: vegType === "veg",
    minRating,
    openOnly,
    query,
  }).filter((r) => !restaurantId || r.id === restaurantId);

  const restaurants = allRestaurants
    .slice(0, 18)
    .map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      price_band: r.price_band,
      is_open: r.is_open,
      eta_minutes: r.estimatedTravelMinutes,
      description: sanitizeRestaurantDescription(r.description),
    }));

  const allDishes = searchDishes({
    city,
    query,
    cuisine,
    restaurantId,
    maxPrice,
    vegType,
    jainFriendly,
    minRating,
    openOnly,
    maxSpiceLevel,
    excludeAllergens,
    maxEtaMinutes,
    sort,
  });

  const rawDishes = allDishes
    .filter((d) => !user || !hasAllergenConflict(d, user.allergens))
    .slice(0, 40);

  const dishes = rawDishes.map((d) => {
    const check = user ? checkDishAllowed(d, user) : { allowed: true as const };
    return {
      id: d.id,
      restaurant_id: d.restaurant_id,
      restaurant_name: d.restaurantName,
      restaurant_cuisine: d.restaurantCuisine,
      name: d.name,
      price: d.price,
      veg_type: d.veg_type,
      jain_friendly: d.jain_friendly,
      spice_level: d.spice_level,
      allergens: d.allergens,
      prep_minutes: d.prep_minutes,
      rating: d.rating,
      eta_minutes: d.deliveryEtaMinutes,
      is_open: d.isOpen,
      not_orderable: !check.allowed,
      reason: check.allowed ? null : check.reason,
      match_reason: d.matchReason,
    };
  });

  return NextResponse.json({
    city,
    supportedCity: true,
    supportedCities: SUPPORTED_CITIES,
    totalRestaurants: allRestaurants.length,
    totalDishes: allDishes.length,
    restaurants,
    dishes,
  });
}
