"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getCollectionById } from "@/lib/collections";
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

  const urlCity = searchParams.get("city") || user?.city || "Bengaluru";
  const urlQuery = searchParams.get("q") || "";
  const urlCuisine = searchParams.get("cuisine") || "";
  const urlCollection = searchParams.get("collection") || "";
  const activeCollection = getCollectionById(urlCollection);
  const urlRestaurantId = searchParams.get("restaurantId") || "";
  const urlMaxPrice = (() => {
    const p = searchParams.get("maxPrice");
    return p && Number.isFinite(Number(p)) && Number(p) > 0
      ? Number(p)
      : undefined;
  })();
  const urlVegType = searchParams.get("vegType") || "";
  const urlJain = searchParams.get("jain") === "true";
  const urlOpenOnly = searchParams.get("openOnly") === "true";
  const urlMinRating = searchParams.get("minRating") || "";
  const urlMaxSpice = searchParams.get("maxSpice") || "";
  const urlMaxEta = searchParams.get("maxEta") || "";
  const urlAllergens = searchParams.get("excludeAllergens");
  const excludeAllergens = urlAllergens
    ? urlAllergens.split(",").map((s) => s.trim()).filter(Boolean)
    : user?.allergens ?? [];
  const excludeAllergensKey = excludeAllergens.join(",");

  const [queryDraft, setQueryDraft] = useState<{ base: string; value: string }>({
    base: urlQuery,
    value: urlQuery,
  });
  const draftQuery = queryDraft.base === urlQuery ? queryDraft.value : urlQuery;
  const [restaurants, setRestaurants] = useState<RestaurantCardData[]>([]);
  const [dishes, setDishes] = useState<DishCardData[]>([]);
  const [totalRestaurants, setTotalRestaurants] = useState(0);
  const [totalDishes, setTotalDishes] = useState(0);
  const [supportedCity, setSupportedCity] = useState(true);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const requestParams = new URLSearchParams({ city: urlCity });
  if (urlQuery.trim()) requestParams.set("q", urlQuery.trim());
  if (urlCuisine) requestParams.set("cuisine", urlCuisine);
  if (urlRestaurantId) requestParams.set("restaurantId", urlRestaurantId);
  if (urlMaxPrice !== undefined) requestParams.set("maxPrice", String(urlMaxPrice));
  if (urlVegType) requestParams.set("vegType", urlVegType);
  if (urlJain) requestParams.set("jain", "true");
  if (urlOpenOnly) requestParams.set("openOnly", "true");
  if (urlMinRating) requestParams.set("minRating", urlMinRating);
  if (urlMaxSpice) requestParams.set("maxSpice", urlMaxSpice);
  if (urlMaxEta) requestParams.set("maxEta", urlMaxEta);
  if (excludeAllergensKey) {
    requestParams.set("excludeAllergens", excludeAllergensKey);
  }
  const requestKey = requestParams.toString();
  const loading = loadedKey !== requestKey && errorKey !== requestKey;

  const updateFilters = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!next.get("city")) next.set("city", urlCity);
    for (const [k, v] of Object.entries(patch)) {
      if (!v) {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    router.push(`/search?${next.toString()}`);
  };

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
          const cRes = await fetch("/api/cart");
          if (cRes.ok) {
            const cJson = (await cRes.json()) as { cart?: Cart };
            if (cJson.cart) setCart(cJson.cart);
          }
        }
      }
    })();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/search?${requestKey}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Could not load search results.");
        return res.json() as Promise<{
          supportedCity: boolean;
          totalRestaurants?: number;
          totalDishes?: number;
          restaurants: RestaurantCardData[];
          dishes: DishCardData[];
        }>;
      })
      .then((json) => {
        if (controller.signal.aborted) return;
        setError(null);
        setSupportedCity(json.supportedCity);
        setRestaurants(json.restaurants);
        setDishes(json.dishes);
        setTotalRestaurants(json.totalRestaurants ?? json.restaurants.length);
        setTotalDishes(json.totalDishes ?? json.dishes.length);
        setLoadedKey(requestKey);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Could not load search results.");
        setErrorKey(requestKey);
      });

    return () => {
      controller.abort();
    };
  }, [requestKey]);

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
        city={urlCity}
        cartCount={cartCount}
        cartTotal={cart?.subtotal ?? 0}
        initialQuery={urlQuery}
        onCityChange={(newCity, updatedUser) => {
          if (updatedUser) setUser(updatedUser);
          updateFilters({ city: newCity });
        }}
      />

      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-xl bg-[#202020] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#747474]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="font-semibold hover:text-[#F26B21]"
            >
              ‹ Back to Home
            </button>
            {activeCollection && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 font-semibold text-[#F26B21]">
                <span>Collection: {activeCollection.title}</span>
                <button
                  type="button"
                  aria-label="Clear collection"
                  onClick={() => updateFilters({ collection: undefined })}
                  className="hover:text-[#202020]"
                >
                  ×
                </button>
              </span>
            )}
          </div>
          <span>Searching in {urlCity}</span>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-2xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = draftQuery.trim();
              setQueryDraft({ base: trimmed, value: trimmed });
              updateFilters({ q: trimmed || undefined });
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="search"
              value={draftQuery}
              onChange={(e) =>
                setQueryDraft({ base: urlQuery, value: e.target.value })
              }
              placeholder="Search dishes, cuisines, or restaurants..."
              className="min-h-[44px] flex-1 rounded-xl border border-stone-300 bg-[#FAF7F2] px-3.5 text-sm focus:border-[#F26B21] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#202020] px-5 text-xs font-bold text-white hover:bg-stone-800"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setBudgetOpen(true)}
              className={`min-h-[44px] rounded-xl border px-4 text-xs font-bold ${
                urlMaxPrice !== undefined
                  ? "border-[#F26B21] bg-[#F26B21] text-white"
                  : "border-stone-300 bg-white text-[#202020]"
              }`}
            >
              {urlMaxPrice !== undefined ? `Max ₹${urlMaxPrice}` : "Budget"}
            </button>
            <button
              type="button"
              onClick={() => {
                setQueryDraft({ base: "", value: "" });
                router.push(`/search?city=${encodeURIComponent(urlCity)}`);
              }}
              className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-4 text-xs font-semibold text-[#747474] hover:text-[#202020]"
            >
              Clear filters
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            <select
              value={urlCuisine}
              onChange={(e) =>
                updateFilters({
                  cuisine: e.target.value || undefined,
                  restaurantId: undefined,
                })
              }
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
              value={urlVegType}
              onChange={(e) =>
                updateFilters({ vegType: e.target.value || undefined })
              }
              aria-label="Veg or non-veg"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">All diets</option>
              <option value="veg">Veg only</option>
              <option value="egg">Egg</option>
              <option value="nonveg">Non-veg</option>
            </select>

            <select
              value={urlMinRating}
              onChange={(e) =>
                updateFilters({ minRating: e.target.value || undefined })
              }
              aria-label="Minimum rating"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">Any rating</option>
              <option value="4">4.0★ &amp; above</option>
              <option value="4.5">4.5★ &amp; above</option>
            </select>

            <select
              value={urlMaxSpice}
              onChange={(e) =>
                updateFilters({ maxSpice: e.target.value || undefined })
              }
              aria-label="Max spice level"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">Any spice</option>
              <option value="2">Mild (≤ 2/5)</option>
              <option value="3">Medium (≤ 3/5)</option>
            </select>

            <select
              value={urlMaxEta}
              onChange={(e) =>
                updateFilters({ maxEta: e.target.value || undefined })
              }
              aria-label="Max delivery ETA"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium"
            >
              <option value="">Any ETA</option>
              <option value="30">Under 30 min</option>
              <option value="45">Under 45 min</option>
            </select>

            <button
              type="button"
              onClick={() =>
                updateFilters({ jain: urlJain ? undefined : "true" })
              }
              className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                urlJain
                  ? "border-[#13845B] bg-[#13845B] text-white"
                  : "border-stone-300 bg-white text-[#202020]"
              }`}
            >
              Jain-friendly
            </button>

            <button
              type="button"
              onClick={() =>
                updateFilters({ openOnly: urlOpenOnly ? undefined : "true" })
              }
              className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                urlOpenOnly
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
                  onClick={() => {
                    const nextAllergens = active
                      ? excludeAllergens.filter((x) => x !== a)
                      : [...excludeAllergens, a];
                    updateFilters({
                      excludeAllergens:
                        nextAllergens.length > 0
                          ? nextAllergens.join(",")
                          : undefined,
                    });
                  }}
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
              No restaurant data for {urlCity}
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
              {urlMaxPrice !== undefined
                ? `No dishes available within ₹${urlMaxPrice}. Try increasing your budget.`
                : "No matching restaurants or dishes found."}
            </h2>
            <p className="mt-1 text-xs text-[#747474]">
              Adjust your filters or clear search to explore all dishes in{" "}
              {urlCity}.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {dishes.length === 0 && urlMaxPrice !== undefined && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
                No dishes available within ₹{urlMaxPrice}. Try increasing your
                budget.
              </div>
            )}

            {dishes.length > 0 && (
              <section>
                <h2 className="text-base font-bold text-[#202020]">
                  {totalDishes > dishes.length
                    ? `Showing ${dishes.length} of ${totalDishes} dishes`
                    : `Dishes (${dishes.length})`}
                  {urlMaxPrice !== undefined ? ` · ₹${urlMaxPrice} or less` : ""}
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
                      userBudget={urlMaxPrice ?? user?.budget}
                      onAdd={handleAddDish}
                      onUpdateQty={handleUpdateQty}
                    />
                  ))}
                </div>
              </section>
            )}

            {restaurants.length > 0 && !urlRestaurantId && (
              <section>
                <h2 className="text-base font-bold text-[#202020]">
                  {totalRestaurants > restaurants.length
                    ? `Showing ${restaurants.length} of ${totalRestaurants} restaurants`
                    : `Restaurants (${restaurants.length})`}
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {restaurants.map((r) => (
                    <RestaurantCard
                      key={r.id}
                      restaurant={r}
                      onClick={(picked) =>
                        updateFilters({ restaurantId: picked.id })
                      }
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
          currentBudget={urlMaxPrice}
          onApply={(b) =>
            updateFilters({ maxPrice: b !== undefined ? String(b) : undefined })
          }
          onClose={() => setBudgetOpen(false)}
        />
      )}
    </div>
  );
}
