"use client";

import { useState } from "react";
import { motion } from "motion/react";
import type { DishVariantOption } from "./dish-variants";
import { Badge } from "./ui/Badge";
import { FoodImage } from "./ui/FoodImage";

export interface DishCardData {
  id: string;
  restaurant_id?: string;
  restaurant_name?: string;
  restaurant_cuisine?: string;
  name: string;
  description?: string;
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
  variants?: DishVariantOption[];
  qty: number;
  cartItems?: { dishId: string; quantity: number }[];
  userBudget?: number;
  onAdd: (dish: DishCardData) => Promise<void>;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
}

export function DishCard({
  dish,
  variants,
  qty,
  cartItems,
  userBudget,
  onAdd,
  onUpdateQty,
}: DishCardProps) {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);

  const activeDish =
    variants && variants.length > 0
      ? (variants[selectedVariantIdx]?.dish ?? dish)
      : dish;
  const activeQty = cartItems
    ? (cartItems.find((i) => i.dishId === activeDish.id)?.quantity ?? 0)
    : qty;

  const isVeg = activeDish.veg_type === "veg";
  const etaLabel =
    activeDish.eta_minutes !== undefined
      ? `${activeDish.eta_minutes} min est.`
      : `${activeDish.prep_minutes} min prep`;
  const underBudget =
    userBudget !== undefined &&
    !activeDish.not_orderable &&
    activeDish.price <= userBudget;

  const handleAdd = async () => {
    if (activeDish.not_orderable) {
      setShaking(true);
      setTimeout(() => setShaking(false), 380);
      return;
    }
    setBusy(true);
    try {
      await onAdd(activeDish);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.article
      whileHover={activeDish.not_orderable ? undefined : { y: -2 }}
      animate={shaking ? { x: [0, -5, 5, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className={`flex items-start justify-between gap-4 rounded-2xl border p-4 transition-shadow ${
        activeDish.not_orderable
          ? "border-[#E7DFD4] bg-[#F4EFE6]/80 opacity-75 grayscale-[30%]"
          : "border-[#E7DFD4] bg-[#FFFDF9] shadow-2xs hover:shadow-md"
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            title={activeDish.veg_type}
            className={`inline-block h-3.5 w-3.5 shrink-0 rounded-xs border ${
              isVeg
                ? "border-[#65A30D] bg-[#ECFCCB]"
                : activeDish.veg_type === "egg"
                  ? "border-amber-600 bg-amber-50"
                  : "border-[#D64545] bg-red-50"
            }`}
          >
            <span
              className={`m-0.5 block h-2 w-2 rounded-full ${
                isVeg
                  ? "bg-[#65A30D]"
                  : activeDish.veg_type === "egg"
                    ? "bg-amber-600"
                    : "bg-[#D64545]"
              }`}
            />
          </span>
          {activeDish.jain_friendly && <Badge tone="green">Jain</Badge>}
          {activeDish.rating >= 4.6 && <Badge tone="orange">Bestseller</Badge>}
          {underBudget && <Badge tone="green">Within budget</Badge>}
          {activeDish.not_orderable && (
            <Badge tone="neutral">Not for your profile</Badge>
          )}
        </div>

        <h3 className="mt-1.5 text-sm font-bold text-[#2C1810]">
          {dish.name}
        </h3>
        {activeDish.restaurant_name && (
          <p className="text-xs font-medium text-[#6B5E57]">
            {activeDish.restaurant_name}
          </p>
        )}
        {activeDish.description && (
          <p className="mt-1 line-clamp-2 text-xs text-[#6B5E57]">
            {activeDish.description}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-extrabold text-[#2C1810]">
            ₹{activeDish.price}
          </span>
          <span className="rounded-md bg-[#65A30D] px-1.5 py-0.5 text-[11px] font-bold text-white">
            {activeDish.rating.toFixed(1)} ★
          </span>
        </div>

        <p className="mt-1.5 text-[11px] text-[#6B5E57]">
          {activeDish.spice_level !== undefined
            ? `Spice ${activeDish.spice_level}/5 · `
            : ""}
          {activeDish.prep_minutes} min prep
          {activeDish.allergens.length > 0
            ? ` · Contains ${activeDish.allergens.join(", ").replace(/_/g, " ")}`
            : ""}
        </p>

        {activeDish.not_orderable && activeDish.reason && (
          <p className="mt-2 rounded-xl border border-stone-200 bg-white/70 px-2.5 py-1.5 text-[11px] font-medium text-[#6B5E57]">
            {activeDish.reason}
          </p>
        )}
      </div>

      <div className="flex w-32 shrink-0 flex-col items-center">
        <div className="relative h-24 w-32 overflow-hidden rounded-xl border border-[#E7DFD4] bg-[#F4EFE6]">
          <FoodImage
            label={activeDish.name}
            alt={activeDish.name}
            sizes="128px"
          />
          <span className="absolute top-1.5 left-1.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-[#2C1810] shadow-xs">
            {etaLabel}
          </span>
        </div>

        <div className="-mt-3 relative z-10 flex w-28 flex-col items-center gap-1.5">
          {variants && variants.length > 1 && !activeDish.not_orderable && (
            <div
              role="group"
              aria-label="Portion size"
              className="grid w-full grid-cols-2 rounded-lg border border-[#E7DFD4] bg-[#FFFDF9] p-0.5 shadow-xs"
            >
              {variants.map((v, idx) => (
                <button
                  key={v.dish.id}
                  type="button"
                  onClick={() => setSelectedVariantIdx(idx)}
                  className={`rounded-md py-1 text-[10px] font-bold transition-colors ${
                    selectedVariantIdx === idx
                      ? "bg-[#ECFCCB] text-[#3F6212]"
                      : "text-[#6B5E57] hover:text-[#2C1810]"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}

          {activeDish.not_orderable ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="min-h-[38px] w-full cursor-not-allowed rounded-xl border border-[#D6CDC2] bg-[#F4EFE6] px-2 text-[11px] font-bold text-[#6B5E57]"
            >
              Blocked
            </button>
          ) : activeQty > 0 ? (
            <div className="flex min-h-[38px] w-full items-center justify-between rounded-xl border border-[#EA580C] bg-[#FFFDF9] px-1.5 text-xs font-extrabold text-[#EA580C] shadow-sm">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() =>
                  void onUpdateQty(activeDish.id, Math.max(0, activeQty - 1))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-orange-50"
              >
                -
              </button>
              <span>{activeQty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => void onUpdateQty(activeDish.id, activeQty + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-orange-50"
              >
                +
              </button>
            </div>
          ) : (
            <motion.button
              type="button"
              disabled={busy}
              whileTap={{ scale: 0.96 }}
              onClick={() => void handleAdd()}
              className="min-h-[38px] w-full rounded-xl border border-[#EA580C] bg-[#FFFDF9] text-xs font-extrabold text-[#EA580C] shadow-sm transition-colors hover:bg-[#EA580C] hover:text-white disabled:opacity-60"
            >
              {busy ? "Adding..." : "ADD"}
            </motion.button>
          )}
        </div>
      </div>
    </motion.article>
  );
}
