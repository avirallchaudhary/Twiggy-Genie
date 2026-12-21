"use client";

import { motion } from "motion/react";
import type { RestaurantCardItem } from "./ResultCards";
import { FoodImage } from "./ui/FoodImage";

const COLLECTIONS = [
  {
    title: "Best biryani near you",
    subtitle: "Top rated dum biryani spots",
    query: "Show biryani options",
    imageLabel: "biryani",
  },
  {
    title: "Light and healthy",
    subtitle: "Veg picks under Rs 300",
    query: "Show light veg food under 300",
    imageLabel: "healthy",
  },
  {
    title: "Sweet tooth",
    subtitle: "Desserts & quick treats",
    query: "Show desserts",
    imageLabel: "desserts",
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
    <div className="space-y-7">
      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold tracking-tight text-stone-900 sm:text-lg">
            Collections
          </h2>
          <span className="text-xs text-stone-500">Curated for {city}</span>
        </div>

        <div className="mt-3 flex gap-3.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0">
          {COLLECTIONS.map((col) => (
            <motion.button
              key={col.title}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.14, ease: "easeOut" }}
              onClick={() => onSelectCollection(col.query)}
              className="group relative h-32 min-w-[230px] shrink-0 overflow-hidden rounded-xl border border-stone-200 text-left shadow-xs sm:min-w-0"
            >
              <FoodImage
                label={col.imageLabel}
                alt={col.title}
                sizes="(max-width: 640px) 230px, 300px"
                className="transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                <p className="text-sm font-bold leading-snug">{col.title}</p>
                <p className="mt-0.5 text-xs text-stone-200">{col.subtitle}</p>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {restaurants.length > 0 && (
        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-bold tracking-tight text-stone-900 sm:text-lg">
              Open restaurants in {city}
            </h2>
            <span className="text-xs text-stone-500">
              {restaurants.length} featured
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((r) => (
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
                    sizes="(max-width: 640px) 100vw, 320px"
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
                  <span className="shrink-0">
                    Rs {r.price_band * 150} for one
                  </span>
                </div>

                <div className="mt-1 text-[11px] font-medium text-emerald-700">
                  Open now
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
