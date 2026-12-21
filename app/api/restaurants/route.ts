import { NextResponse } from "next/server";
import { searchRestaurants } from "@/lib/search";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const city = searchParams.get("city")?.trim() || "Bengaluru";
  const restaurants = searchRestaurants({ city, openOnly: true })
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      price_band: r.price_band,
      is_open: r.is_open,
      eta_minutes: r.estimatedTravelMinutes,
    }));

  return NextResponse.json({ restaurants });
}
