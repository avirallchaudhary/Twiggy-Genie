"use client";

import { useState } from "react";
import { motion } from "motion/react";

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
  allergens: string[];
  prep_minutes: number;
  rating: number;
  eta_minutes?: number;
  not_orderable: boolean;
  reason: string | null;
  over_budget_note?: string | null;
}

interface ResultCardsProps {
  restaurants?: RestaurantCardItem[];
  dishes?: DishCardItem[];
  onSelectRestaurant: (restaurant: RestaurantCardItem) => void;
  onAddDish: (dish: DishCardItem) => Promise<boolean>;
}

export function ResultCards({
  restaurants,
  dishes,
  onSelectRestaurant,
  onAddDish,
}: ResultCardsProps) {
  const [flyingId, setFlyingId] = useState<string | null>(null);
  const [shakingId, setShakingId] = useState<string | null>(null);

  const handleAddClick = async (dish: DishCardItem) => {
    if (dish.not_orderable) {
      setShakingId(dish.id);
      setTimeout(() => setShakingId(null), 400);
      return;
    }
    const ok = await onAddDish(dish);
    if (ok) {
      setFlyingId(dish.id);
      setTimeout(() => setFlyingId(null), 350);
    } else {
      setShakingId(dish.id);
      setTimeout(() => setShakingId(null), 400);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      {restaurants && restaurants.length > 0 && (
        <div className="grid gap-2.5 rounded-lg bg-zinc-100 p-2.5 sm:grid-cols-2">
          {restaurants.slice(0, 6).map((r) => (
            <div
              key={r.id}
              className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-3 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-zinc-900">{r.name}</h3>
                  <span className="shrink-0 text-xs font-semibold text-orange-600">
                    ★ {r.rating.toFixed(1)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-600">
                  {r.cuisine} · {r.city}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {"₹".repeat(r.price_band)} · {r.eta_minutes} min ·{" "}
                  {r.is_open ? "Open" : "Closed"}
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.12, ease: "easeOut" }}
                onClick={() => onSelectRestaurant(r)}
                className="mt-3 min-h-[44px] w-full rounded-md border border-orange-500 bg-white px-3 text-xs font-semibold text-orange-600 hover:bg-orange-50"
              >
                View menu
              </motion.button>
            </div>
          ))}
        </div>
      )}

      {dishes && dishes.length > 0 && (
        <div className="grid gap-2.5 rounded-lg bg-zinc-100 p-2.5 sm:grid-cols-2">
          {dishes.slice(0, 10).map((d) => {
            const isVeg = d.veg_type === "veg";
            const isFlying = flyingId === d.id;
            const isShaking = shakingId === d.id;

            return (
              <motion.div
                key={d.id}
                animate={
                  isShaking
                    ? { x: [0, -5, 5, -4, 4, 0] }
                    : isFlying
                      ? { y: -8, scale: 0.97, opacity: 0.85 }
                      : { x: 0, y: 0, scale: 1, opacity: 1 }
                }
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-3 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        title={d.veg_type}
                        className={`inline-block h-3 w-3 shrink-0 rounded-xs border ${
                          isVeg
                            ? "border-green-600 bg-green-600"
                            : d.veg_type === "egg"
                              ? "border-amber-500 bg-amber-500"
                              : "border-red-600 bg-red-600"
                        }`}
                      />
                      <h4 className="text-sm font-semibold text-zinc-900">
                        {d.name}
                      </h4>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-orange-600">
                      Rs {d.price}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-zinc-500">
                    <span className="font-medium text-orange-600">
                      ★ {d.rating.toFixed(1)}
                    </span>{" "}
                    · {d.eta_minutes ?? d.prep_minutes + 15} min
                  </p>

                  {d.over_budget_note && !d.not_orderable && (
                    <p className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                      {d.over_budget_note}
                    </p>
                  )}

                  {d.not_orderable && d.reason && (
                    <p className="mt-1.5 rounded bg-red-50 px-2 py-1 text-[11px] text-red-700">
                      {d.reason}
                    </p>
                  )}
                </div>

                <motion.button
                  type="button"
                  disabled={d.not_orderable}
                  whileTap={d.not_orderable ? undefined : { scale: 0.97 }}
                  transition={{ duration: 0.12, ease: "easeOut" }}
                  onClick={() => handleAddClick(d)}
                  className={`mt-3 min-h-[44px] w-full rounded-md px-3 text-xs font-semibold ${
                    d.not_orderable
                      ? "cursor-not-allowed border border-zinc-200 bg-zinc-100 text-zinc-400"
                      : "bg-orange-500 text-white hover:bg-orange-600"
                  }`}
                >
                  {d.not_orderable ? "Blocked" : "Add to cart"}
                </motion.button>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
