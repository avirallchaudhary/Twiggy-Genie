"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { FoodImage } from "./ui/FoodImage";

export interface CuisineCategoryItem {
  label: string;
  cuisine: string;
  imageLabel: string;
}

const CATEGORIES: CuisineCategoryItem[] = [
  { label: "Biryani", cuisine: "Biryani", imageLabel: "biryani" },
  { label: "South Indian", cuisine: "South Indian", imageLabel: "south indian" },
  { label: "North Indian", cuisine: "North Indian", imageLabel: "north indian" },
  { label: "Chinese", cuisine: "Chinese", imageLabel: "chinese" },
  { label: "Street Food", cuisine: "Street Food", imageLabel: "street food" },
  { label: "Healthy", cuisine: "Healthy", imageLabel: "healthy" },
  { label: "Seafood", cuisine: "Seafood", imageLabel: "seafood" },
  { label: "Desserts", cuisine: "Desserts", imageLabel: "desserts" },
];

interface CuisineCarouselProps {
  city?: string;
  onSelectCuisine: (cuisine: string) => void;
}

const CITY_MISSING_CUISINES: Record<string, Set<string>> = {
  bengaluru: new Set(["Biryani", "Healthy", "Seafood"]),
  pune: new Set(["Biryani", "Healthy", "Seafood"]),
  delhi: new Set(["Biryani"]),
};

export function CuisineCarousel({ city = "Bengaluru", onSelectCuisine }: CuisineCarouselProps) {
  const missing = CITY_MISSING_CUISINES[city.trim().toLowerCase()] ?? new Set<string>();
  const orderedCategories = [
    ...CATEGORIES.filter((c) => !missing.has(c.cuisine)),
    ...CATEGORIES.filter((c) => missing.has(c.cuisine)),
  ];
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener("resize", updateScrollButtons);
    return () => window.removeEventListener("resize", updateScrollButtons);
  }, [updateScrollButtons]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <section className="border-y border-stone-200 bg-[#FAF7F2] px-4 py-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#202020] sm:text-xl">
              Inspiration for your first order
            </h2>
            <p className="text-xs text-[#747474]">
              Pick a cuisine to browse matching restaurants and dishes
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => scrollByStep(-1)}
              aria-label="Previous cuisines"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-300 bg-white text-sm font-bold text-[#202020] shadow-2xs transition-colors hover:border-[#F26B21] disabled:cursor-not-allowed disabled:opacity-35"
            >
              ‹
            </button>
            <button
              type="button"
              disabled={!canNext}
              onClick={() => scrollByStep(1)}
              aria-label="Next cuisines"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-300 bg-white text-sm font-bold text-[#202020] shadow-2xs transition-colors hover:border-[#F26B21] disabled:cursor-not-allowed disabled:opacity-35"
            >
              ›
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          onScroll={updateScrollButtons}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 sm:gap-6"
        >
          {orderedCategories.map((cat, idx) => {
            const unavailable = missing.has(cat.cuisine);
            return (
              <motion.button
                key={cat.label}
                type="button"
                initial={{ opacity: 0.9, scale: 0.97 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.18) }}
                onClick={() => onSelectCuisine(cat.cuisine)}
                className={`group flex w-28 shrink-0 snap-start flex-col items-center gap-2 text-center sm:w-36 md:!opacity-100 md:!transform-none ${
                  unavailable ? "opacity-55" : ""
                }`}
              >
                <span className="relative h-24 w-24 overflow-hidden rounded-full border-2 border-white shadow-sm ring-1 ring-stone-200 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:ring-[#F26B21] sm:h-28 sm:w-28">
                  <FoodImage
                    label={cat.imageLabel}
                    alt={cat.label}
                    sizes="112px"
                    className="transition-transform duration-300 group-hover:scale-105"
                  />
                </span>
                <span className="text-xs font-semibold text-[#202020] group-hover:text-[#F26B21] sm:text-sm">
                  {cat.label}
                </span>
                {unavailable && (
                  <span className="text-[10px] text-[#747474]">
                    Not in {city}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
