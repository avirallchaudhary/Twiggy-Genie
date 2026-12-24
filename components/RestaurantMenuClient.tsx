"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { checkDishAllowed } from "@/lib/guardrails";
import type { Cart, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { DishCard, type DishCardData } from "./DishCard";
import { groupDishVariants } from "./dish-variants";
import { FoodImage } from "./ui/FoodImage";

export interface RestaurantDetailData {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  price_band: number;
  is_open: boolean;
  travel_minutes: number;
  description: string;
}

export function RestaurantMenuClient({
  restaurant,
  dishes,
}: {
  restaurant: RestaurantDetailData;
  dishes: DishCardData[];
}) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<Cart | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menuQuery, setMenuQuery] = useState("");
  const [menuCategory, setMenuCategory] = useState<
    "all" | "veg" | "jain" | "bestseller" | "budget"
  >("all");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  };

  useEffect(() => {
    (async () => {
      try {
        const sRes = await fetch("/api/session");
        if (!sRes.ok) return;
        const sJson = (await sRes.json()) as {
          user?: UserProfile | null;
          cart?: Cart | null;
        };
        if (!sJson.user) return;
        setUser(sJson.user);
        if (sJson.cart) setCart(sJson.cart);
      } finally {
        setAuthLoading(false);
      }
    })();
  }, []);

  const safeDishes = user
    ? dishes.filter(
        (d) =>
          checkDishAllowed(
            {
              id: d.id,
              restaurant_id: d.restaurant_id ?? restaurant.id,
              name: d.name,
              veg_type: d.veg_type,
              jain_friendly: d.jain_friendly,
              spice_level: d.spice_level ?? 2,
              allergens: d.allergens,
              price: d.price,
              prep_minutes: d.prep_minutes,
              rating: d.rating,
            },
            user
          ).allowed
      )
    : dishes;
  const hiddenCount = dishes.length - safeDishes.length;

  const handleAddDish = async (dish: DishCardData) => {
    if (!restaurant.is_open) {
      showToast(`${restaurant.name} is currently closed and cannot take orders.`);
      return;
    }
    if (!user) {
      router.push(`/account?next=${encodeURIComponent(`/restaurants/${restaurant.id}`)}`);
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
    if (!restaurant.is_open) {
      showToast(`${restaurant.name} is currently closed and cannot take orders.`);
      return;
    }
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

  const filteredDishes = safeDishes.filter((d) => {
    if (
      menuQuery.trim() &&
      !d.name.toLowerCase().includes(menuQuery.trim().toLowerCase())
    ) {
      return false;
    }
    if (menuCategory === "veg" && d.veg_type !== "veg") return false;
    if (menuCategory === "jain" && !d.jain_friendly) return false;
    if (menuCategory === "bestseller" && d.rating < 4.6) return false;
    if (
      menuCategory === "budget" &&
      user?.budget !== undefined &&
      d.price > user.budget
    ) {
      return false;
    }
    return true;
  });
  const closedReason = `${restaurant.name} is currently closed and cannot take orders.`;
  const groupedMenuDishes = groupDishVariants(filteredDishes).map((entry) =>
    restaurant.is_open
      ? entry
      : {
          dish: {
            ...entry.dish,
            not_orderable: true,
            reason: closedReason,
          },
          variants: entry.variants?.map((v) => ({
            ...v,
            dish: {
              ...v.dish,
              not_orderable: true,
              reason: closedReason,
            },
          })),
        }
  );

  const categoryPills: {
    id: "all" | "veg" | "jain" | "bestseller" | "budget";
    label: string;
  }[] = [
    { id: "all", label: "All" },
    { id: "veg", label: "Veg" },
    { id: "jain", label: "Jain-friendly" },
    { id: "bestseller", label: "Bestseller" },
    ...(user?.budget ? [{ id: "budget" as const, label: `Under ₹${user.budget}` }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
      <AppHeader
        user={user}
        loadingAuth={authLoading}
        city={restaurant.city}
        cartCount={cartCount}
        cartTotal={cart?.subtotal ?? 0}
        onCityChange={(newCity, updatedUser) => {
          if (updatedUser) setUser(updatedUser);
          router.push(`/search?city=${encodeURIComponent(newCity)}`);
        }}
      />

      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-xl bg-[#202020] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <div className="mb-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#747474]">
          <Link href="/" className="hover:text-[#F26B21]">
            ‹ Back to Home
          </Link>
          <span>/</span>
          <Link
            href={`/search?city=${encodeURIComponent(restaurant.city)}`}
            className="hover:text-[#F26B21]"
          >
            {restaurant.city} Search
          </Link>
        </div>

        <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="relative h-48 bg-stone-100 md:col-span-4 md:h-auto">
              <FoodImage
                label={restaurant.cuisine}
                alt={`${restaurant.name} — ${restaurant.cuisine}`}
                sizes="(max-width: 768px) 100vw, 360px"
              />
            </div>

            <div className="flex flex-col justify-between p-5 md:col-span-8">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h1 className="text-2xl font-extrabold tracking-tight text-[#202020]">
                      {restaurant.name}
                    </h1>
                    <p className="mt-1 text-sm text-[#747474]">
                      {restaurant.cuisine} · {restaurant.city} ·{" "}
                      {"₹".repeat(Math.max(1, Math.min(4, restaurant.price_band)))}
                    </p>
                  </div>
                  <span className="rounded-lg bg-[#13845B] px-2.5 py-1 text-xs font-bold text-white">
                    {restaurant.rating.toFixed(1)} ★
                  </span>
                </div>

                {restaurant.description && (
                  <p className="mt-3 text-xs leading-relaxed text-[#747474]">
                    {restaurant.description}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-semibold">
                <span
                  className={`rounded-full px-2.5 py-1 ${
                    restaurant.is_open
                      ? "bg-emerald-50 text-[#13845B]"
                      : "bg-red-50 text-[#D64545]"
                  }`}
                >
                  {restaurant.is_open ? "Open now" : "Currently closed"}
                </span>
                <span className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[#202020]">
                  ~{restaurant.travel_minutes} min travel
                </span>
                <span className="text-[#747474]">
                  {safeDishes.length} available dishes
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8">
          {!restaurant.is_open && (
            <div
              role="status"
              className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#D64545]"
            >
              Currently closed — {restaurant.name} is not accepting orders right now.
            </div>
          )}
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-[#2C1810]">Menu</h2>
            {user && hiddenCount > 0 && (
              <p className="text-xs font-medium text-[#6B5E57]">
                {hiddenCount} dish(es) hidden for your {user.diet} / allergen
                profile
              </p>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="search"
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder="Search this menu..."
              aria-label="Search this menu"
              className="min-h-[42px] w-full rounded-full border border-[#E7DFD4] bg-[#FFFDF9] px-4 text-sm text-[#2C1810] placeholder:text-[#6B5E57] focus:border-[#EA580C] focus:outline-none sm:max-w-xs"
            />
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categoryPills.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setMenuCategory(pill.id)}
                  className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    menuCategory === pill.id
                      ? "border-[#84CC16] bg-[#ECFCCB] text-[#3F6212]"
                      : "border-[#E7DFD4] bg-[#FFFDF9] text-[#6B5E57] hover:text-[#2C1810]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {authLoading ? (
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9]"
                />
              ))}
            </div>
          ) : groupedMenuDishes.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 text-sm text-[#6B5E57]">
              No dishes match your dietary and allergen profile or menu filter
              at this restaurant.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groupedMenuDishes.map((entry) => (
                <DishCard
                  key={entry.dish.id}
                  dish={entry.dish}
                  variants={entry.variants}
                  qty={
                    cart?.items.find((i) => i.dishId === entry.dish.id)
                      ?.quantity ?? 0
                  }
                  cartItems={cart?.items}
                  userBudget={user?.budget}
                  onAdd={handleAddDish}
                  onUpdateQty={handleUpdateQty}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {cartCount > 0 && cart && (
        <div className="fixed inset-x-4 bottom-[148px] z-30 md:hidden">
          <Link
            href="/cart"
            className="flex min-h-[46px] items-center justify-between rounded-2xl bg-[#EA580C] px-4 py-2.5 text-xs font-bold text-white shadow-lg"
          >
            <span>
              {cartCount} item{cartCount > 1 ? "s" : ""} · ₹{cart.subtotal}
            </span>
            <span>View Cart ›</span>
          </Link>
        </div>
      )}

      <AppFooter />
    </div>
  );
}
