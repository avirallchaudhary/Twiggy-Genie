"use client";

import Link from "next/link";
import { motion } from "motion/react";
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
  const content = (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.14, ease: "easeOut" }}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-stone-200 bg-white p-2.5 text-left transition-shadow hover:shadow-md"
    >
      <div className="relative h-36 w-full overflow-hidden rounded-lg bg-stone-100">
        <FoodImage
          label={restaurant.cuisine}
          alt={`${restaurant.name} — ${restaurant.cuisine}`}
          sizes="(max-width: 640px) 100vw, 340px"
          className="transition-transform duration-300 group-hover:scale-105"
        />
        <span className="absolute bottom-2 right-2 rounded-md bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[#202020] shadow-xs">
          ~{restaurant.eta_minutes} min travel
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-bold text-[#202020]">
          {restaurant.name}
        </h3>
        <span
          title="Restaurant rating"
          aria-label={`Restaurant rating ${restaurant.rating.toFixed(1)}`}
          className="shrink-0 rounded-md bg-[#13845B] px-1.5 py-0.5 text-[11px] font-bold text-white"
        >
          {restaurant.rating.toFixed(1)} ★
        </span>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[#747474]">
        <span className="truncate">{restaurant.cuisine}</span>
        <span className="shrink-0">
          ₹{restaurant.price_band * 150} for one
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        <span
          className={
            restaurant.is_open
              ? "font-semibold text-[#13845B]"
              : "font-medium text-[#747474]"
          }
        >
          {restaurant.is_open ? "Open now" : "Closed"}
        </span>
        <span className="font-semibold text-[#F26B21] group-hover:underline">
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
