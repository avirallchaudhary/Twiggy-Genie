"use client";

import { useState } from "react";
import { motion } from "motion/react";
import type { Cart } from "@/lib/types";
import { CategoryMark } from "./CategoryRow";

export interface RestaurantCardItem {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  price_band: number;
  is_open: boolean;
  eta_minutes: number;
}

export interface DishCardItem {
  id: string;
  name: string;
  price: number;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level?: number;
  allergens: string[];
  prep_minutes: number;
  rating: number;
  eta_minutes?: number;
  not_orderable: boolean;
  reason: string | null;
  over_budget_note?: string | null;
}

function getCuisineVisual(label: string): {
  gradient: string;
  icon: "bowl" | "dosa" | "noodles" | "skewer" | "leaf" | "cupcake";
} {
  const lower = label.toLowerCase();
  if (lower.includes("biryani") || lower.includes("pulao")) {
    return {
      gradient: "from-amber-500 via-orange-500 to-amber-600 text-white",
      icon: "bowl",
    };
  }
  if (
    lower.includes("south") ||
    lower.includes("dosa") ||
    lower.includes("idli") ||
    lower.includes("upma") ||
    lower.includes("rice")
  ) {
    return {
      gradient: "from-amber-500 via-yellow-500 to-orange-500 text-white",
      icon: "dosa",
    };
  }
  if (
    lower.includes("chinese") ||
    lower.includes("noodle") ||
    lower.includes("manchurian")
  ) {
    return {
      gradient: "from-rose-500 via-red-500 to-orange-500 text-white",
      icon: "noodles",
    };
  }
  if (
    lower.includes("street") ||
    lower.includes("chaat") ||
    lower.includes("tikka")
  ) {
    return {
      gradient: "from-orange-500 via-amber-500 to-red-500 text-white",
      icon: "skewer",
    };
  }
  if (
    lower.includes("dessert") ||
    lower.includes("sweet") ||
    lower.includes("halwa") ||
    lower.includes("jamun")
  ) {
    return {
      gradient: "from-pink-500 via-rose-500 to-fuchsia-500 text-white",
      icon: "cupcake",
    };
  }
  if (lower.includes("salad") || lower.includes("healthy")) {
    return {
      gradient: "from-teal-500 via-emerald-500 to-green-600 text-white",
      icon: "leaf",
    };
  }
  return {
    gradient: "from-red-500 via-orange-500 to-amber-500 text-white",
    icon: "bowl",
  };
}

function buildDishDescription(d: DishCardItem): string {
  const parts: string[] = [];
  if (d.spice_level !== undefined) parts.push(`Spice ${d.spice_level}/5`);
  parts.push(`${d.prep_minutes} min prep`);
  if (d.jain_friendly) parts.push("Jain-friendly");
  if (d.allergens.length > 0) {
    const cleanAllergens = d.allergens.map((a) => a.replace(/_/g, " "));
    parts.push(`Contains ${cleanAllergens.join(", ")}`);
  }
  return parts.join(" · ");
}

export interface MenuHeaderInfo {
  name: string;
  cuisine?: string;
  rating?: number;
  eta_minutes?: number;
  is_open?: boolean;
}

interface ResultCardsProps {
  restaurants?: RestaurantCardItem[];
  dishes?: DishCardItem[];
  menuHeader?: MenuHeaderInfo;
  cart: Cart | null;
  userBudget: number;
  onSelectRestaurant: (restaurant: RestaurantCardItem) => void;
  onAddDish: (dish: DishCardItem, sourceRect?: DOMRect) => Promise<boolean>;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
}

export function ResultCards({
  restaurants,
  dishes,
  menuHeader,
  cart,
  userBudget,
  onSelectRestaurant,
  onAddDish,
  onUpdateQty,
}: ResultCardsProps) {
  const [shakingId, setShakingId] = useState<string | null>(null);

  const getCartQty = (dishId: string): number =>
    cart?.items.find((i) => i.dishId === dishId)?.quantity ?? 0;

  const handleAddClick = async (
    dish: DishCardItem,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (dish.not_orderable) {
      setShakingId(dish.id);
      setTimeout(() => setShakingId(null), 420);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const ok = await onAddDish(dish, rect);
    if (!ok) {
      setShakingId(dish.id);
      setTimeout(() => setShakingId(null), 420);
    }
  };

  return (
    <div className="mt-3 space-y-5">
      {restaurants && restaurants.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.slice(0, 6).map((r) => {
            const visual = getCuisineVisual(r.cuisine);
            const priceForOne = r.price_band * 150;

            return (
              <motion.button
                key={r.id}
                type="button"
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                onClick={() => onSelectRestaurant(r)}
                className="flex flex-col rounded-2xl bg-white p-2.5 text-left transition-shadow hover:shadow-md"
              >
                <div
                  className={`relative flex h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${visual.gradient}`}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                      backgroundImage:
                        "radial-gradient(#ffffff 1px, transparent 1px)",
                      backgroundSize: "12px 12px",
                    }}
                  />
                  <CategoryMark icon={visual.icon} className="relative h-14 w-14 text-white drop-shadow-xs" />
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <h3 className="truncate text-sm font-bold text-zinc-900">
                    {r.name}
                  </h3>
                  <span className="shrink-0 rounded-md bg-green-700 px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {r.rating.toFixed(1)} ★
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="truncate">{r.cuisine}</span>
                  <span className="shrink-0">Rs {priceForOne} for one</span>
                </div>

                <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
                  <span className={r.is_open ? "text-green-700 font-medium" : ""}>
                    {r.is_open ? "Open" : "Closed"}
                  </span>
                  <span className="font-medium text-zinc-700">
                    {r.eta_minutes} min
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {dishes && dishes.length > 0 && (
        <div className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {menuHeader && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-50 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">
                  {menuHeader.name}
                </h3>
                <p className="text-xs text-zinc-600">
                  {menuHeader.cuisine ?? "Restaurant"} ·{" "}
                  <span
                    className={
                      menuHeader.is_open === false
                        ? "font-medium text-zinc-500"
                        : "font-medium text-green-700"
                    }
                  >
                    {menuHeader.is_open === false ? "Closed" : "Open now"}
                  </span>
                  {menuHeader.eta_minutes !== undefined
                    ? ` · ${menuHeader.eta_minutes} min`
                    : ""}
                </p>
              </div>
              {menuHeader.rating !== undefined && (
                <span className="rounded-md bg-green-700 px-2 py-0.5 text-xs font-bold text-white">
                  {menuHeader.rating.toFixed(1)} ★
                </span>
              )}
            </div>
          )}
          {dishes.slice(0, 10).map((d) => {
            const isVeg = d.veg_type === "veg";
            const isShaking = shakingId === d.id;
            const qty = getCartQty(d.id);
            const eta = d.eta_minutes ?? d.prep_minutes + 15;
            const isBestseller = d.rating > 4.5;
            const underBudget = !d.not_orderable && d.price <= userBudget;
            const visual = getCuisineVisual(d.name);

            return (
              <motion.div
                key={d.id}
                animate={isShaking ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className={`flex items-start justify-between gap-4 p-4 ${
                  d.not_orderable ? "bg-red-50/35" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      title={d.veg_type}
                      className={`inline-block h-3.5 w-3.5 shrink-0 rounded-xs border ${
                        isVeg
                          ? "border-green-600 bg-green-600"
                          : d.veg_type === "egg"
                            ? "border-amber-500 bg-amber-500"
                            : "border-red-600 bg-red-600"
                      }`}
                    />
                    {isBestseller && (
                      <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">
                        Bestseller
                      </span>
                    )}
                    {underBudget && (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                        Under your budget
                      </span>
                    )}
                  </div>

                  <h4 className="mt-1.5 text-sm font-bold text-zinc-900">
                    {d.name}
                  </h4>

                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-sm font-bold text-zinc-900">
                      Rs {d.price}
                    </span>
                    <span className="rounded bg-green-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {d.rating.toFixed(1)} ★
                    </span>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs text-zinc-500">
                    {buildDishDescription(d)}
                  </p>

                  {d.over_budget_note && !d.not_orderable && (
                    <p className="mt-1.5 inline-block rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                      {d.over_budget_note}
                    </p>
                  )}

                  {d.not_orderable && d.reason && (
                    <p className="mt-1.5 rounded bg-red-50 px-2 py-1 text-[11px] text-red-700">
                      {d.reason}
                    </p>
                  )}
                </div>

                <div className="relative flex w-28 shrink-0 flex-col items-center">
                  <div
                    className={`relative flex h-24 w-28 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${
                      d.not_orderable
                        ? "from-red-200 to-rose-200 text-red-500"
                        : visual.gradient
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-20"
                      style={{
                        backgroundImage:
                          "radial-gradient(#ffffff 1px, transparent 1px)",
                        backgroundSize: "10px 10px",
                      }}
                    />
                    <span className="absolute top-1.5 left-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-zinc-900 shadow-2xs">
                      {eta} MINS
                    </span>
                    <CategoryMark
                      icon={visual.icon}
                      className={`relative h-12 w-12 ${
                        d.not_orderable ? "text-red-500" : "text-white drop-shadow-xs"
                      }`}
                    />
                  </div>

                  <div className="relative z-10 -mt-4 w-24">
                    {d.not_orderable ? (
                      <button
                        type="button"
                        disabled
                        className="min-h-[36px] w-full cursor-not-allowed rounded-lg border border-red-200 bg-red-50 text-xs font-bold uppercase text-red-400 shadow-xs"
                      >
                        Blocked
                      </button>
                    ) : qty > 0 ? (
                      <div className="flex min-h-[36px] w-full items-center justify-between rounded-lg bg-orange-500 px-1.5 text-white shadow-md">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => void onUpdateQty(d.id, qty - 1)}
                          aria-label={`Decrease ${d.name}`}
                          className="flex h-8 w-7 items-center justify-center text-sm font-bold"
                        >
                          -
                        </motion.button>
                        <span className="text-xs font-bold">{qty}</span>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => void onUpdateQty(d.id, qty + 1)}
                          aria-label={`Increase ${d.name}`}
                          className="flex h-8 w-7 items-center justify-center text-sm font-bold"
                        >
                          +
                        </motion.button>
                      </div>
                    ) : (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={{ duration: 0.12, ease: "easeOut" }}
                        onClick={(e) => handleAddClick(d, e)}
                        className="min-h-[36px] w-full rounded-lg border border-orange-500 bg-orange-50 text-xs font-extrabold uppercase text-orange-600 shadow-sm hover:bg-orange-100"
                      >
                        ADD
                      </motion.button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
