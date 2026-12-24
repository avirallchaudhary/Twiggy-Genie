"use client";

import { useState } from "react";
import { motion } from "motion/react";
import type { Cart } from "@/lib/types";
import { Badge } from "./ui/Badge";
import { FoodImage } from "./ui/FoodImage";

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

export interface MenuHeaderInfo {
  name: string;
  cuisine?: string;
  rating?: number;
  eta_minutes?: number;
  is_open?: boolean;
  maxPrice?: number;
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

  const visibleDishes = (dishes ?? []).filter((d) => !d.not_orderable);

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
            const priceForOne = r.price_band * 150;

            return (
              <motion.button
                key={r.id}
                type="button"
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                onClick={() => onSelectRestaurant(r)}
                className="group flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white p-2.5 text-left transition-shadow hover:shadow-md"
              >
                <div className="relative h-32 w-full overflow-hidden rounded-lg bg-stone-100">
                  <FoodImage
                    label={r.cuisine}
                    alt={`${r.name} — ${r.cuisine}`}
                    sizes="(max-width: 640px) 100vw, 300px"
                    className="transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-2 right-2 rounded-md bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-stone-800 shadow-xs">
                    {r.eta_minutes} min
                  </span>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <h3 className="truncate text-sm font-bold text-stone-900">
                    {r.name}
                  </h3>
                  <span className="shrink-0 rounded-md bg-emerald-700 px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {r.rating.toFixed(1)} ★
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-stone-500">
                  <span className="truncate">{r.cuisine}</span>
                  <span className="shrink-0">Rs {priceForOne} for one</span>
                </div>

                <div className="mt-1 text-[11px] font-medium">
                  <span className={r.is_open ? "text-emerald-700" : "text-stone-500"}>
                    {r.is_open ? "Open now" : "Closed"}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {dishes && dishes.length > 0 && (
        <div className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xs">
          {menuHeader && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f6f3ee] px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  {menuHeader.name}
                </h3>
                <p className="text-xs text-stone-600">
                  {menuHeader.cuisine ?? "Restaurant"} ·{" "}
                  <span
                    className={
                      menuHeader.is_open === false
                        ? "font-medium text-stone-500"
                        : "font-medium text-emerald-700"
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
                <Badge tone="green">{menuHeader.rating.toFixed(1)} ★</Badge>
              )}
            </div>
          )}

          {visibleDishes.slice(0, 10).map((d) => {
            const isVeg = d.veg_type === "veg";
            const isShaking = shakingId === d.id;
            const qty = getCartQty(d.id);
            const eta = d.eta_minutes ?? d.prep_minutes + 15;
            const isBestseller = d.rating > 4.5;
            const effectiveBudget =
              typeof menuHeader?.maxPrice === "number"
                ? Math.min(userBudget, menuHeader.maxPrice)
                : userBudget;
            const underBudget =
              !d.not_orderable &&
              !d.over_budget_note &&
              d.price <= effectiveBudget;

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
                          ? "border-emerald-600 bg-emerald-600"
                          : d.veg_type === "egg"
                            ? "border-amber-500 bg-amber-500"
                            : "border-red-600 bg-red-600"
                      }`}
                    />
                    {isBestseller && <Badge tone="orange">Bestseller</Badge>}
                    {underBudget && <Badge tone="blue">Under your budget</Badge>}
                  </div>

                  <h4 className="mt-1.5 text-sm font-bold text-stone-900">
                    {d.name}
                  </h4>

                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-sm font-bold text-stone-900">
                      Rs {d.price}
                    </span>
                    <Badge tone="green">{d.rating.toFixed(1)} ★</Badge>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs text-stone-500">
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
                  <div className="relative h-24 w-28 overflow-hidden rounded-xl bg-stone-100 shadow-xs">
                    <FoodImage
                      label={`${menuHeader?.cuisine ?? ""} ${d.name}`}
                      alt={d.name}
                      sizes="112px"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
                    <span className="absolute top-1.5 left-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-stone-900 shadow-2xs">
                      {eta} MINS
                    </span>
                  </div>

                  <div className="relative z-10 -mt-4 w-24">
                    {d.not_orderable ? (
                      <button
                        type="button"
                        disabled
                        className="min-h-[36px] w-full cursor-not-allowed rounded-lg border border-red-200 bg-red-50 text-xs font-bold uppercase text-red-500 shadow-xs"
                      >
                        Blocked
                      </button>
                    ) : qty > 0 ? (
                      <div className="flex min-h-[36px] w-full items-center justify-between rounded-lg bg-orange-600 px-1.5 text-white shadow-md">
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
                        className="min-h-[36px] w-full rounded-lg border border-orange-500 bg-white text-xs font-extrabold uppercase text-orange-600 shadow-md hover:bg-orange-50"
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
