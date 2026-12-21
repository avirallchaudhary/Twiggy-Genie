"use client";

import { motion } from "motion/react";
import { CategoryMark } from "./CategoryRow";
import type { RestaurantCardItem } from "./ResultCards";

const COLLECTIONS = [
  {
    title: "Best biryani near you",
    subtitle: "Top rated rice & spice spots",
    query: "Show biryani options",
    gradient: "from-amber-600 via-orange-500 to-amber-500",
    icon: "bowl" as const,
  },
  {
    title: "Light and healthy",
    subtitle: "Veg picks under Rs 300",
    query: "Show light veg food under 300",
    gradient: "from-emerald-600 via-teal-500 to-green-500",
    icon: "leaf" as const,
  },
  {
    title: "Sweet tooth",
    subtitle: "Desserts & quick treats",
    query: "Show desserts",
    gradient: "from-rose-500 via-pink-500 to-fuchsia-500",
    icon: "cupcake" as const,
  },
];

interface FeaturedSectionProps {
  city: string;
  restaurants: RestaurantCardItem[];
  onSelectRestaurant: (restaurant: RestaurantCardItem) => void;
  onSelectCollection: (query: string) => void;
}

export function FeaturedSection({
  city,
  restaurants,
  onSelectRestaurant,
  onSelectCollection,
}: FeaturedSectionProps) {
  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-base font-bold text-zinc-900 sm:text-lg">
          Collections
        </h2>
        <div className="mt-2.5 flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0">
          {COLLECTIONS.map((col) => (
            <motion.button
              key={col.title}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.14, ease: "easeOut" }}
              onClick={() => onSelectCollection(col.query)}
              className={`flex min-h-[88px] min-w-[230px] shrink-0 items-center justify-between gap-3 rounded-xl bg-gradient-to-br ${col.gradient} p-4 text-left text-white shadow-xs sm:min-w-0`}
            >
              <div>
                <p className="text-sm font-bold leading-snug">{col.title}</p>
                <p className="mt-1 text-xs text-white/85">{col.subtitle}</p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
                <CategoryMark icon={col.icon} className="h-5 w-5 text-white" />
              </span>
            </motion.button>
          ))}
        </div>
      </section>

      {restaurants.length > 0 && (
        <section>
          <h2 className="text-base font-bold text-zinc-900 sm:text-lg">
            Open restaurants in {city}
          </h2>
          <div className="mt-2.5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((r) => (
              <motion.button
                key={r.id}
                type="button"
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                onClick={() => onSelectRestaurant(r)}
                className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-2.5 text-left transition-shadow hover:shadow-md"
              >
                <div className="flex h-24 w-full items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-red-500">
                  <CategoryMark icon="bowl" className="h-12 w-12 text-white" />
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
                  <span className="shrink-0">
                    Rs {r.price_band * 150} for one
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
                  <span className="font-medium text-green-700">Open</span>
                  <span className="font-medium text-zinc-700">
                    {r.eta_minutes} min
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
