"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Badge } from "./ui/Badge";
import { FoodImage } from "./ui/FoodImage";

export interface DishCardData {
  id: string;
  restaurant_id?: string;
  restaurant_name?: string;
  restaurant_cuisine?: string;
  name: string;
  price: number;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level?: number;
  allergens: string[];
  prep_minutes: number;
  rating: number;
  eta_minutes?: number;
  not_orderable?: boolean;
  reason?: string | null;
}

interface DishCardProps {
  dish: DishCardData;
  qty: number;
  userBudget?: number;
  onAdd: (dish: DishCardData) => Promise<void>;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
}

export function DishCard({
  dish,
  qty,
  userBudget,
  onAdd,
  onUpdateQty,
}: DishCardProps) {
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const isVeg = dish.veg_type === "veg";
  const etaLabel =
    dish.eta_minutes !== undefined
      ? `${dish.eta_minutes} min est.`
      : `${dish.prep_minutes} min prep`;
  const underBudget =
    userBudget !== undefined && !dish.not_orderable && dish.price <= userBudget;

  const handleAdd = async () => {
    if (dish.not_orderable) {
      setShaking(true);
      setTimeout(() => setShaking(false), 380);
      return;
    }
    setBusy(true);
    try {
      await onAdd(dish);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.article
      animate={shaking ? { x: [0, -5, 5, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={`flex items-start justify-between gap-4 rounded-xl border p-4 transition-shadow ${
        dish.not_orderable
          ? "border-red-200 bg-red-50/30"
          : "border-stone-200 bg-white hover:shadow-sm"
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            title={dish.veg_type}
            className={`inline-block h-3.5 w-3.5 shrink-0 rounded-xs border ${
              isVeg
                ? "border-[#13845B] bg-[#13845B]"
                : dish.veg_type === "egg"
                  ? "border-amber-500 bg-amber-500"
                  : "border-[#D64545] bg-[#D64545]"
            }`}
          />
          {dish.jain_friendly && <Badge tone="green">Jain</Badge>}
          {dish.rating > 4.5 && <Badge tone="orange">Bestseller</Badge>}
          {underBudget && <Badge tone="blue">Within budget</Badge>}
        </div>

        <h3 className="mt-1.5 text-sm font-bold text-[#202020]">{dish.name}</h3>

        {dish.restaurant_name && (
          <p className="mt-0.5 text-xs text-[#747474]">
            {dish.restaurant_name}
          </p>
        )}

        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-sm font-bold text-[#202020]">
            ₹{dish.price}
          </span>
          <Badge tone="green">{dish.rating.toFixed(1)} ★ dish</Badge>
        </div>

        <p className="mt-1.5 text-xs text-[#747474]">
          {dish.spice_level !== undefined ? `Spice ${dish.spice_level}/5 · ` : ""}
          {dish.prep_minutes} min prep
          {dish.allergens.length > 0
            ? ` · Contains ${dish.allergens
                .map((a) => a.replace(/_/g, " "))
                .join(", ")}`
            : ""}
        </p>

        {dish.not_orderable && dish.reason && (
          <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1 text-[11px] font-medium text-[#D64545]">
            {dish.reason}
          </p>
        )}
      </div>

      <div className="relative flex w-28 shrink-0 flex-col items-center">
        <div className="relative h-24 w-28 overflow-hidden rounded-xl bg-stone-100 shadow-xs">
          <FoodImage
            label={dish.name}
            fallbackLabel={dish.restaurant_cuisine}
            alt={dish.name}
            sizes="112px"
          />
          <span className="absolute top-1.5 left-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-[#202020] shadow-2xs">
            {etaLabel}
          </span>
        </div>

        <div className="relative z-10 -mt-4 w-24">
          {dish.not_orderable ? (
            <button
              type="button"
              disabled
              className="min-h-[36px] w-full cursor-not-allowed rounded-lg border border-red-200 bg-red-50 text-xs font-bold uppercase text-[#D64545] shadow-xs"
            >
              Blocked
            </button>
          ) : qty > 0 ? (
            <div className="flex min-h-[36px] w-full items-center justify-between rounded-lg bg-[#F26B21] px-1.5 text-white shadow-md">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onUpdateQty(dish.id, qty - 1)}
                aria-label={`Decrease ${dish.name}`}
                className="flex h-8 w-7 items-center justify-center text-sm font-bold"
              >
                -
              </button>
              <span className="text-xs font-bold">{qty}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onUpdateQty(dish.id, qty + 1)}
                aria-label={`Increase ${dish.name}`}
                className="flex h-8 w-7 items-center justify-center text-sm font-bold"
              >
                +
              </button>
            </div>
          ) : (
            <motion.button
              type="button"
              disabled={busy}
              whileTap={{ scale: 0.97 }}
              onClick={() => void handleAdd()}
              className="min-h-[36px] w-full rounded-lg border border-[#F26B21] bg-white text-xs font-extrabold uppercase text-[#F26B21] shadow-md hover:bg-orange-50 disabled:opacity-60"
            >
              {busy ? "..." : "ADD"}
            </motion.button>
          )}
        </div>
      </div>
    </motion.article>
  );
}
