import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { RestaurantMenuClient } from "@/components/RestaurantMenuClient";
import { getAuthenticatedUserFromToken } from "@/lib/auth";
import {
  checkDishAllowed,
  hasAllergenConflict,
  sanitizeRestaurantDescription,
} from "@/lib/guardrails";
import { getMenu } from "@/lib/search";

async function RestaurantMenuContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const cookieStore = await cookies();
  const { id } = await params;
  const menu = getMenu(id);
  if (!menu) {
    notFound();
  }

  const user = await getAuthenticatedUserFromToken(
    cookieStore.get("twiggy_session")?.value
  );

  const safeMenuDishes = user
    ? menu.dishes.filter((d) => !hasAllergenConflict(d, user.allergens))
    : menu.dishes;

  const dishes = safeMenuDishes.map((d) => {
    const check = user ? checkDishAllowed(d, user) : { allowed: true as const };
    return {
      id: d.id,
      restaurant_id: d.restaurant_id,
      restaurant_name: menu.restaurant.name,
      restaurant_cuisine: menu.restaurant.cuisine,
      name: d.name,
      price: d.price,
      veg_type: d.veg_type,
      jain_friendly: d.jain_friendly,
      spice_level: d.spice_level,
      allergens: d.allergens,
      prep_minutes: d.prep_minutes,
      rating: d.rating,
      eta_minutes: d.deliveryEtaMinutes,
      is_open: menu.restaurant.is_open,
      not_orderable: !check.allowed,
      reason: check.allowed ? null : check.reason,
    };
  });

  return (
    <RestaurantMenuClient
      restaurant={{
        id: menu.restaurant.id,
        name: menu.restaurant.name,
        city: menu.restaurant.city,
        cuisine: menu.restaurant.cuisine,
        rating: menu.restaurant.rating,
        price_band: menu.restaurant.price_band,
        is_open: menu.restaurant.is_open,
        travel_minutes: menu.travelMinutes,
        description: sanitizeRestaurantDescription(menu.restaurant.description),
      }}
      dishes={dishes}
    />
  );
}

export default function RestaurantMenuPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] p-8">
          <div className="mx-auto h-64 max-w-6xl animate-pulse rounded-2xl border border-stone-200 bg-white" />
        </div>
      }
    >
      <RestaurantMenuContent params={params} />
    </Suspense>
  );
}
