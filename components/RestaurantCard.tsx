"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  getFavouritesServerSnapshot,
  loadFavouriteRestaurantIds,
  subscribeFavourites,
  toggleFavouriteRestaurantId,
} from "./dish-variants";
import { FoodImage } from "./ui/FoodImage";

export interface RestaurantCardData {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  price_band: number;
  is_open: boolean;
  eta_minutes: number;
  veg_dish_count?: number;
}

export function RestaurantCard({
  restaurant,
  href,
  onClick,
}: {
  restaurant: RestaurantCardData;
  href?: string;
  onClick?: (restaurant: RestaurantCardData) => void;
}) {
  const favIds = useSyncExternalStore(
    subscribeFavourites,
    loadFavouriteRestaurantIds,
    getFavouritesServerSnapshot
  );
  const isFav = favIds.includes(restaurant.id);

  const handleToggleFav = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavouriteRestaurantId(restaurant.id);
  };

  const content = (
    <motion.div
      whileHover={restaurant.is_open ? { y: -3 } : undefined}
      transition={{ duration: 0.14, ease: "easeOut" }}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border p-3 text-left transition-shadow ${
        restaurant.is_open
          ? "border-[#E7DFD4] bg-[#FFFDF9] shadow-2xs hover:shadow-md"
          : "border-[#E7DFD4] bg-[#F4EFE6]/80 opacity-65 grayscale-[35%]"
      }`}
    >
      <div className="relative h-36 w-full overflow-hidden rounded-xl bg-[#F4EFE6]">
        <FoodImage
          label={restaurant.cuisine}
          alt={`${restaurant.name} — ${restaurant.cuisine}`}
          sizes="(max-width: 640px) 100vw, 340px"
          className="transition-transform duration-300 group-hover:scale-105"
        />
        <button
          type="button"
          onClick={handleToggleFav}
          aria-label={
            isFav
              ? `Remove ${restaurant.name} from favourites`
              : `Save ${restaurant.name} to favourites`
          }
          aria-pressed={isFav}
          className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-sm shadow-xs backdrop-blur-xs transition-transform hover:scale-105"
        >
          <span className={isFav ? "text-[#EA580C]" : "text-[#6B5E57]"}>
            {isFav ? "♥" : "♡"}
          </span>
        </button>
        <span className="absolute bottom-2 right-2 rounded-lg bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[#2C1810] shadow-xs">
          ~{restaurant.eta_minutes} min
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-bold text-[#2C1810]">
          {restaurant.name}
        </h3>
        <span
          title="Restaurant rating"
          aria-label={`Restaurant rating ${restaurant.rating.toFixed(1)}`}
          className="shrink-0 rounded-lg bg-[#65A30D] px-1.5 py-0.5 text-[11px] font-bold text-white"
        >
          {restaurant.rating.toFixed(1)} ★
        </span>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[#6B5E57]">
        <span className="truncate">{restaurant.cuisine}</span>
        <span className="shrink-0">
          ₹{restaurant.price_band * 150} for one
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        <span
          className={
            restaurant.is_open
              ? "font-semibold text-[#65A30D]"
              : "font-semibold text-[#6B5E57]"
          }
        >
          {restaurant.is_open ? "Open now" : "Closed"}
          {restaurant.veg_dish_count !== undefined
            ? ` · ${restaurant.veg_dish_count} veg`
            : ""}
        </span>
        <span
          className={`font-semibold ${
            restaurant.is_open
              ? "text-[#EA580C] group-hover:underline"
              : "text-[#6B5E57]"
          }`}
        >
          View menu ›
        </span>
      </div>
    </motion.div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full">
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onClick?.(restaurant)}
      className="block h-full w-full text-left"
    >
      {content}
    </button>
  );
}
