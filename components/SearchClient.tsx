"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Cart, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { BudgetDrawer } from "./BudgetDrawer";
import { DishCard, type DishCardData } from "./DishCard";
import { RestaurantCard, type RestaurantCardData } from "./RestaurantCard";

const ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

const CUISINES = [
  "Biryani",
  "South Indian",
  "North Indian",
  "Chinese",
  "Street Food",
  "Healthy",
  "Seafood",
  "Desserts",
];

export function SearchClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);

  const [city, setCity] = useState(searchParams.get("city") || "Bengaluru");
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [cuisine, setCuisine] = useState(searchParams.get("cuisine") || "");
  const [restaurantId, setRestaurantId] = useState(
    searchParams.get("restaurantId") || ""
  );
  const [maxPrice, setMaxPrice] = useState<number | undefined>(() => {
    const p = searchParams.get("maxPrice");
    return p && Number.isFinite(Number(p)) ? Number(p) : undefined;
  });
  const [vegType, setVegType] = useState(searchParams.get("vegType") || "");
  const [jain, setJain] = useState(searchParams.get("jain") === "true");
  const [openOnly, setOpenOnly] = useState(
    searchParams.get("openOnly") === "true"
  );
  const [minRating, setMinRating] = useState(
    searchParams.get("minRating") || ""
  );
  const [maxSpice, setMaxSpice] = useState(searchParams.get("maxSpice") || "");
  const [maxEta, setMaxEta] = useState(searchParams.get("maxEta") || "");
  const [excludeAllergens, setExcludeAllergens] = useState<string[]>([]);

  const [restaurants, setRestaurants] = useState<RestaurantCardData[]>([]);
  const [dishes, setDishes] = useState<DishCardData[]>([]);
  const [supportedCity, setSupportedCity] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  };

  useEffect(() => {
    (async () => {
      const pRes = await fetch("/api/profile");
      if (pRes.ok) {
        const json = (await pRes.json()) as { user?: UserProfile };
        if (json.user) {
          setUser(json.user);
          if (!searchParams.get("city")) setCity(json.user.city);
          setExcludeAllergens(json.user.allergens);
          const cRes = await fetch("/api/cart");
          if (cRes.ok) {
            const cJson = (await cRes.json()) as { cart?: Cart };
            if (cJson.cart) setCart(cJson.cart);
          }
        }
      }
    })();
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ city });
    if (query.trim()) params.set("q", query.trim());
    if (cuisine) params.set("cuisine", cuisine);
    if (restaurantId) params.set("restaurantId", restaurantId);
    if (maxPrice !== undefined) params.set("maxPrice", String(maxPrice));
    if (vegType) params.set("vegType", vegType);
    if (jain) params.set("jain", "true");
    if (openOnly) params.set("openOnly", "true");
    if (minRating) params.set("minRating", minRating);
    if (maxSpice) params.set("maxSpice", maxSpice);
    if (maxEta) params.set("maxEta", maxEta);
    if (excludeAllergens.length > 0) {
      params.set("excludeAllergens", excludeAllergens.join(","));
    }

    fetch(`/api/search?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("Could not load search results.");
        return res.json() as Promise<{
          supportedCity: boolean;
          restaurants: RestaurantCardData[];
          dishes: DishCardData[];
        }>;
      })
      .then((json) => {
        if (cancelled) return;
        setError(null);
        setSupportedCity(json.supportedCity);
        setRestaurants(json.restaurants);
        setDishes(json.dishes);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load search results.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    city,
    cuisine,
    excludeAllergens,
    jain,
    maxEta,
    maxPrice,
    maxSpice,
    minRating,
    openOnly,
    query,
    restaurantId,
    vegType,
  ]);

  const handleAddDish = async (dish: DishCardData) => {
    if (!user) {
      router.push("/account?next=/search");
      return;
    }
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", dishId: dish.id, quantity: 1 }),
    });
    const json = (await res.json()) as { cart?: Cart; error?: string };
    if (!res.ok || !json.cart) {
      showToast(json.error ?? "Could not add dish.");
      return;
    }
    setCart(json.cart);
    showToast(`Added ${dish.name} to cart.`);
  };

  const handleUpdateQty = async (dishId: string, quantity: number) => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", dishId, quantity }),
    });
    const json = (await res.json()) as { cart?: Cart; error?: string };
    if (!res.ok || !json.cart) {
      showToast(json.error ?? "Could not update cart.");
      return;
    }
    setCart(json.cart);
  };

  const cartCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#202020]">
      <AppHeader
        user={user}
        city={city}
        cartCount={cartCount}
        cartTotal={cart?.subtotal ?? 0}
        initialQuery={query}
        onCityChange={(newCity, updatedUser) => {
          setCity(newCity);
          if (updatedUser) setUser(updatedUser);
        }}
      />

      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-xl bg-[#202020] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes, cuisines, or restaurants..."
              className="min-h-[44px] flex-1 rounded-xl border border-stone-300 bg-[#FAF7F2] px-3.5 text-sm focus:border-[#F26B21] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setBudgetOpen(true)}
              className={`min-h-[44px] rounded-xl border px-4 text-xs font-bold ${
                maxPrice !== undefined
                  ? "border-[#F26B21] bg-[#F26B21] text-white"
                  : "border-stone-300 bg-white text-[#202020]"
              }`}
            >
              {maxPrice !== undefined ? `Max ₹${maxPrice}` : "Budget"}
            </button>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCuisine("");
                setRestaurantId("");
                setMaxPrice(undefined);
                setVegType("");
                setJain(false);
                setOpenOnly(false);
                setMinRating("");
                setMaxSpice("");
                setMaxEta("");
              }}
              className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-4 text-xs font-semibold text-[#747474] hover:text-[#202020]"
            >
              Clear filters
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <select
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              aria-label="Cuisine"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">All cuisines</option>
              {CUISINES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={vegType}
              onChange={(e) => setVegType(e.target.value)}
              aria-label="Veg or non-veg"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">All diets</option>
              <option value="veg">Veg only</option>
              <option value="egg">Egg</option>
              <option value="nonveg">Non-veg</option>
            </select>

            <select
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              aria-label="Minimum rating"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">Any rating</option>
              <option value="4">4.0★ &amp; above</option>
              <option value="4.5">4.5★ &amp; above</option>
            </select>

            <select
              value={maxSpice}
              onChange={(e) => setMaxSpice(e.target.value)}
              aria-label="Max spice level"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">Any spice</option>
              <option value="2">Mild (≤ 2/5)</option>
              <option value="3">Medium (≤ 3/5)</option>
            </select>

            <select
              value={maxEta}
              onChange={(e) => setMaxEta(e.target.value)}
              aria-label="Max delivery ETA"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">Any ETA</option>
              <option value="30">Under 30 min</option>
              <option value="45">Under 45 min</option>
            </select>

            <button
              type="button"
              onClick={() => setJain((v) => !v)}
              className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                jain
                  ? "border-[#13845B] bg-[#13845B] text-white"
                  : "border-stone-300 bg-white text-[#202020]"
              }`}
            >
              Jain-friendly
            </button>

            <button
              type="button"
              onClick={() => setOpenOnly((v) => !v)}
              className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                openOnly
                  ? "border-[#F26B21] bg-[#F26B21] text-white"
                  : "border-stone-300 bg-white text-[#202020]"
              }`}
            >
              Open now
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-[#747474]">
              Exclude allergens:
            </span>
            {ALLERGENS.map((a) => {
              const active = excludeAllergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() =>
                    setExcludeAllergens((prev) =>
                      prev.includes(a)
                        ? prev.filter((x) => x !== a)
                        : [...prev, a]
                    )
                  }
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    active
                      ? "border-[#D64545] bg-red-50 text-[#D64545]"
                      : "border-stone-200 bg-[#FAF7F2] text-[#747474]"
                  }`}
                >
                  {a.replace(/_/g, " ")}
                </button>
              );
            })}
          </div>
        </div>

        {!supportedCity ? (
          <div className="mt-6 rounded-xl border border-stone-200 bg-white p-6 text-center">
            <h2 className="text-base font-bold text-[#202020]">
              No restaurant data for {city}
            </h2>
            <p className="mt-1 text-sm text-[#747474]">
              Please choose Bengaluru, Mumbai, Delhi, Hyderabad, Pune, or
              Chennai from the location selector.
            </p>
          </div>
        ) : error ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#D64545]">
            {error}
          </div>
        ) : loading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-xl border border-stone-200 bg-white"
              />
            ))}
          </div>
        ) : dishes.length === 0 && restaurants.length === 0 ? (
          <div className="mt-6 rounded-xl border border-stone-200 bg-white p-8 text-center">
            <h2 className="text-base font-bold text-[#202020]">
              {maxPrice !== undefined
                ? `No dishes available within ₹${maxPrice}. Try increasing your budget.`
                : "No matching restaurants or dishes found."}
            </h2>
            <p className="mt-1 text-xs text-[#747474]">
              Adjust your filters or clear search to explore all dishes in{" "}
              {city}.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {dishes.length === 0 && maxPrice !== undefined && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
                No dishes available within ₹{maxPrice}. Try increasing your
                budget.
              </div>
            )}

            {dishes.length > 0 && (
              <section>
                <h2 className="text-base font-bold text-[#202020]">
                  Dishes ({dishes.length})
                  {maxPrice !== undefined ? ` · ₹${maxPrice} or less` : ""}
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {dishes.map((d) => (
                    <DishCard
                      key={d.id}
                      dish={d}
                      qty={
                        cart?.items.find((i) => i.dishId === d.id)?.quantity ??
                        0
                      }
                      userBudget={maxPrice ?? user?.budget}
                      onAdd={handleAddDish}
                      onUpdateQty={handleUpdateQty}
                    />
                  ))}
                </div>
              </section>
            )}

            {restaurants.length > 0 && !restaurantId && (
              <section>
                <h2 className="text-base font-bold text-[#202020]">
                  Restaurants ({restaurants.length})
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {restaurants.map((r) => (
                    <RestaurantCard
                      key={r.id}
                      restaurant={r}
                      onClick={(picked) => setRestaurantId(picked.id)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <AppFooter />

      {budgetOpen && (
        <BudgetDrawer
          currentBudget={maxPrice}
          onApply={(b) => setMaxPrice(b)}
          onClose={() => setBudgetOpen(false)}
        />
      )}
    </div>
  );
}
