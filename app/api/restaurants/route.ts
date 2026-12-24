import { NextResponse } from "next/server";
import { isSupportedCity, searchRestaurants, SUPPORTED_CITIES } from "@/lib/search";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const city = searchParams.get("city")?.trim() || "Bengaluru";

  if (!isSupportedCity(city)) {
    return NextResponse.json(
      {
        error: `Unsupported city "${city}". Supported cities: ${SUPPORTED_CITIES.join(", ")}.`,
        supportedCity: false,
        supportedCities: SUPPORTED_CITIES,
        restaurants: [],
      },
      { status: 400 }
    );
  }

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

  return NextResponse.json({ supportedCity: true, restaurants });
}
