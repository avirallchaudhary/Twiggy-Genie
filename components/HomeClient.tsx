"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildCollectionHref, CURATED_COLLECTIONS } from "@/lib/collections";
import type { Cart, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { BudgetDrawer } from "./BudgetDrawer";
import { CuisineCarousel } from "./CuisineCarousel";
import { DishCard, type DishCardData } from "./DishCard";
import { groupDishVariants } from "./dish-variants";
import { RestaurantCard, type RestaurantCardData } from "./RestaurantCard";
import { FoodImage } from "./ui/FoodImage";

export function HomeClient() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [city, setCity] = useState("Bengaluru");
  const [cart, setCart] = useState<Cart | null>(null);

  const [restaurants, setRestaurants] = useState<RestaurantCardData[]>([]);
  const [dishes, setDishes] = useState<DishCardData[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);

  const [searchInput, setSearchInput] = useState("");
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<number | undefined>(
    undefined
  );
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  };

  const loadCart = useCallback(async () => {
    const res = await fetch("/api/cart");
    if (!res.ok) return;
    const json = (await res.json()) as { cart?: Cart };
    if (json.cart) setCart(json.cart);
  }, []);

  const loadCityFeed = useCallback(
    async (targetCity: string, maxPrice?: number) => {
      setLoadingFeed(true);
      try {
        const params = new URLSearchParams({
          city: targetCity,
          openOnly: "true",
        });
        if (maxPrice !== undefined) params.set("maxPrice", String(maxPrice));
        const res = await fetch(`/api/search?${params.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as {
          restaurants?: RestaurantCardData[];
          dishes?: DishCardData[];
        };
        setRestaurants((json.restaurants ?? []).slice(0, 6));
        setDishes((json.dishes ?? []).slice(0, 6));
      } finally {
        setLoadingFeed(false);
      }
    },
    []
  );

  useEffect(() => {
    (async () => {
      let activeCity = "Bengaluru";
      try {
        const sessionRes = await fetch("/api/session");
        if (sessionRes.ok) {
          const json = (await sessionRes.json()) as {
            user?: UserProfile | null;
            cart?: Cart | null;
          };
          if (json.user) {
            setUser(json.user);
            activeCity = json.user.city;
            setCity(activeCity);
            if (json.cart) setCart(json.cart);
          }
        }
      } finally {
        setLoadingAuth(false);
      }
      await loadCityFeed(activeCity);
    })();
  }, [loadCart, loadCityFeed]);

  const ensureSessionForCart = async (): Promise<boolean> => {
    if (user) return true;
    router.push("/account?next=/");
    return false;
  };

  const handleAddDish = async (dish: DishCardData) => {
    if (!(await ensureSessionForCart())) return;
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
  const groupedDishes = groupDishVariants(dishes);

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
      <AppHeader
        user={user}
        loadingAuth={loadingAuth}
        city={city}
        cartCount={cartCount}
        cartTotal={cart?.subtotal ?? 0}
        onCityChange={(newCity, updatedUser) => {
          setCity(newCity);
          if (updatedUser) setUser(updatedUser);
          void loadCityFeed(newCity, selectedBudget);
        }}
      />

      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-2xl bg-[#2C1810] px-4 py-2.5 text-xs font-medium text-[#FBF8F3] shadow-lg">
          {toast}
        </div>
      )}

      <main className="flex-1">
        <section className="bg-[#2C1810] px-4 py-10 text-[#FBF8F3] sm:py-14">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-wider text-[#FB923C]">
                Smart food discovery in {city}
              </p>
              <h1 className="mt-2 hidden text-3xl font-extrabold tracking-tight text-[#FFFDF9] sm:block sm:text-4xl">
                Order food that fits your diet, allergies, and budget.
              </h1>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#FFFDF9] sm:hidden">
                What are you craving today?
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#E7DFD4] sm:text-base">
                Browse verified menus, filter by exact price, or talk to Genie
                AI in English and Hinglish. Every dish is checked on the server
                before it reaches your cart.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const params = new URLSearchParams({ city });
                  if (searchInput.trim()) params.set("q", searchInput.trim());
                  if (selectedBudget !== undefined) {
                    params.set("maxPrice", String(selectedBudget));
                  }
                  router.push(`/search?${params.toString()}`);
                }}
                className="mt-6 flex flex-col gap-2.5 sm:flex-row"
              >
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search dishes or restaurants (e.g. dosa, biryani)"
                  className="min-h-[46px] flex-1 rounded-full border border-white/15 bg-[#FFFDF9] px-4 text-sm text-[#2C1810] placeholder:text-[#6B5E57] focus:border-[#EA580C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setBudgetOpen(true)}
                  className="min-h-[46px] rounded-full border border-white/20 bg-white/10 px-5 text-xs font-bold text-[#FFFDF9] backdrop-blur-xs transition-colors hover:border-[#FB923C] hover:bg-white/15"
                >
                  {selectedBudget !== undefined
                    ? `Budget: ≤ ₹${selectedBudget}`
                    : "Select budget"}
                </button>
                <button
                  type="submit"
                  className="min-h-[46px] rounded-full bg-[#EA580C] px-7 text-sm font-bold text-white transition-colors hover:bg-[#c2410c]"
                >
                  Search
                </button>
              </form>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/genie"
                  className="inline-flex min-h-[44px] items-center rounded-full bg-[#7C3AED] px-5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#6D28D9]"
                >
                  Open Genie AI Workspace ›
                </Link>
                <Link
                  href={`/search?city=${encodeURIComponent(city)}&vegType=veg`}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-white/20 bg-white/10 px-4 text-xs font-semibold text-[#FBF8F3] transition-colors hover:border-[#84CC16] hover:bg-[#84CC16]/20"
                >
                  Pure Veg in {city}
                </Link>
                <Link
                  href={`/search?city=${encodeURIComponent(city)}&jain=true`}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-white/20 bg-white/10 px-4 text-xs font-semibold text-[#FBF8F3] transition-colors hover:border-[#84CC16] hover:bg-[#84CC16]/20"
                >
                  Jain-friendly
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              <div className="relative h-44 overflow-hidden rounded-2xl shadow-sm">
                <FoodImage
                  label="biryani"
                  alt="Hyderabadi dum biryani"
                  sizes="260px"
                  priority
                />
              </div>
              <div className="relative mt-5 h-44 overflow-hidden rounded-2xl shadow-sm">
                <FoodImage
                  label="south indian"
                  alt="Masala dosa with chutney and sambar"
                  sizes="260px"
                  priority
                />
              </div>
            </div>
          </div>
        </section>

        <CuisineCarousel
          city={city}
          onSelectCuisine={(cuisine) =>
            router.push(
              `/search?city=${encodeURIComponent(city)}&cuisine=${encodeURIComponent(cuisine)}`
            )
          }
        />

        <section className="mx-auto max-w-7xl px-4 py-10">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#202020] sm:text-xl">
                Featured restaurants in {city}
              </h2>
              <p className="text-xs text-[#747474]">
                Open now with calculated delivery ETA
              </p>
            </div>
            <Link
              href={`/search?city=${encodeURIComponent(city)}&openOnly=true`}
              className="text-xs font-bold text-[#F26B21] hover:underline"
            >
              See all ›
            </Link>
          </div>

          {loadingFeed ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-60 animate-pulse rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9]"
                />
              ))}
            </div>
          ) : restaurants.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 text-sm text-[#6B5E57]">
              No open restaurants found in {city}. Try switching to Bengaluru,
              Mumbai, Delhi, Hyderabad, Pune, or Chennai.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {restaurants.map((r) => (
                <RestaurantCard
                  key={r.id}
                  restaurant={r}
                  href={`/restaurants/${encodeURIComponent(r.id)}`}
                />
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#FFFDF9] px-4 py-10">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#2C1810] sm:text-xl">
                  {user ? "Recommended for your profile" : `Popular dishes in ${city}`}
                </h2>
                <p className="text-xs text-[#6B5E57]">
                  {user
                    ? `Filtered for ${user.diet} diet${user.allergens.length ? `, excluding ${user.allergens.join(", ").replace(/_/g, " ")}` : ""}`
                    : "Sign in on Account to apply personal diet and allergen filters"}
                </p>
              </div>
              <Link
                href={`/search?city=${encodeURIComponent(city)}`}
                className="text-xs font-bold text-[#EA580C] hover:underline"
              >
                Browse menu ›
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groupedDishes.map((entry) => (
                <DishCard
                  key={entry.dish.id}
                  dish={entry.dish}
                  variants={entry.variants}
                  qty={
                    cart?.items.find((i) => i.dishId === entry.dish.id)
                      ?.quantity ?? 0
                  }
                  cartItems={cart?.items}
                  userBudget={selectedBudget ?? user?.budget}
                  onAdd={handleAddDish}
                  onUpdateQty={handleUpdateQty}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-10">
          <h2 className="text-lg font-bold tracking-tight text-[#202020] sm:text-xl">
            Curated collections
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {CURATED_COLLECTIONS.map((col) => (
              <Link
                key={col.id}
                href={buildCollectionHref(col, city)}
                className="group relative h-36 overflow-hidden rounded-xl border border-stone-200 shadow-xs"
              >
                <FoodImage
                  label={col.imageLabel}
                  alt={col.title}
                  sizes="380px"
                  className="transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className="text-sm font-bold">{col.title}</p>
                  <p className="mt-0.5 text-xs text-stone-200">
                    {col.subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <AppFooter />

      {budgetOpen && (
        <BudgetDrawer
          currentBudget={selectedBudget}
          onApply={(b) => {
            setSelectedBudget(b);
            void loadCityFeed(city, b);
          }}
          onClose={() => setBudgetOpen(false)}
        />
      )}
    </div>
  );
}
