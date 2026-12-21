"use client";

import { useRef } from "react";
import { motion } from "motion/react";

export interface CategoryItem {
  label: string;
  query: string;
  accent: string;
  icon: "bowl" | "dosa" | "noodles" | "skewer" | "leaf" | "cupcake";
}

const CATEGORIES: CategoryItem[] = [
  {
    label: "Biryani",
    query: "Show biryani options",
    accent: "from-amber-100 to-orange-100 text-amber-800",
    icon: "bowl",
  },
  {
    label: "South Indian",
    query: "Show South Indian food",
    accent: "from-yellow-100 to-amber-100 text-amber-800",
    icon: "dosa",
  },
  {
    label: "Chinese",
    query: "Show Chinese food",
    accent: "from-rose-100 to-orange-100 text-rose-700",
    icon: "noodles",
  },
  {
    label: "Street Food",
    query: "Show street food",
    accent: "from-orange-100 to-yellow-100 text-orange-800",
    icon: "skewer",
  },
  {
    label: "Healthy",
    query: "Show light veg food under 300",
    accent: "from-green-100 to-emerald-100 text-green-700",
    icon: "leaf",
  },
  {
    label: "Desserts",
    query: "Show desserts",
    accent: "from-pink-100 to-rose-100 text-pink-700",
    icon: "cupcake",
  },
];

export const FILTER_CHIPS = [
  { id: "pure_veg", label: "Pure Veg", query: "Show pure veg restaurants" },
  { id: "jain", label: "Jain", query: "Show jain friendly food" },
  { id: "under_300", label: "Under 300", query: "Show veg food under 300" },
  { id: "top_rated", label: "Top rated", query: "Show top rated restaurants" },
  { id: "open_now", label: "Open now", query: "Show open restaurants near me" },
] as const;

export function CategoryMark({
  icon,
  className = "h-7 w-7",
}: {
  icon: CategoryItem["icon"];
  className?: string;
}) {
  switch (icon) {
    case "bowl":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M5 10h14l-1.2 7.5a2 2 0 0 1-2 1.5H8.2a2 2 0 0 1-2-1.5L5 10Z" strokeLinejoin="round" />
          <path d="M4 10h16M9 7c0-1.2.8-1.8.8-2.8M12 7c0-1.2.8-1.8.8-2.8M15 7c0-1.2.8-1.8.8-2.8" strokeLinecap="round" />
        </svg>
      );
    case "dosa":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 16 18 6l2 10H4Z" strokeLinejoin="round" />
          <circle cx="14" cy="13" r="1.5" fill="currentColor" />
        </svg>
      );
    case "noodles":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 13h16a7 7 0 0 1-16 0Z" />
          <path d="M7 9l10-4M7 12l10-2" strokeLinecap="round" />
        </svg>
      );
    case "skewer":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M5 19 19 5" strokeLinecap="round" />
          <circle cx="10" cy="14" r="2" fill="currentColor" />
          <circle cx="14" cy="10" r="2" fill="currentColor" />
        </svg>
      );
    case "leaf":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M19 5c-7 0-12 4-12 11 4 0 12-1 12-11Z" strokeLinejoin="round" />
          <path d="M7 16c2-2 5-4 8-6" strokeLinecap="round" />
        </svg>
      );
    case "cupcake":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 13h12l-1.5 6h-9L6 13Z" strokeLinejoin="round" />
          <path d="M5 13a4 4 0 0 1 3.5-4 3.5 3.5 0 0 1 7 0A4 4 0 0 1 19 13" />
        </svg>
      );
  }
}

interface CategoryRowProps {
  activeFilter: string | null;
  onSelectCategory: (query: string) => void;
  onToggleFilter: (id: string, query: string) => void;
}

export function CategoryRow({
  activeFilter,
  onSelectCategory,
  onToggleFilter,
}: CategoryRowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollRight = () => {
    scrollRef.current?.scrollBy({ left: 220, behavior: "smooth" });
  };

  return (
    <>
      <section className="border-b border-zinc-200 bg-white px-4 py-2.5">
        <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto">
          {FILTER_CHIPS.map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <motion.button
                key={chip.id}
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                onClick={() => onToggleFilter(chip.id, chip.query)}
                className={`min-h-[40px] shrink-0 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-orange-500 bg-orange-500 text-white"
                    : "border-zinc-300 bg-white text-zinc-700 hover:border-orange-400"
                }`}
              >
                {chip.label}
              </motion.button>
            );
          })}
        </div>
      </section>

      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.05, ease: "easeOut" }}
        className="group relative border-b border-zinc-200 bg-zinc-100/80 px-4 py-4"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900 sm:text-lg">
              Inspiration for your first order
            </h2>
          </div>

          <div className="relative">
            <div
              ref={scrollRef}
              className="flex items-center gap-5 overflow-x-auto pb-1 sm:gap-7 lg:justify-between"
            >
              {CATEGORIES.map((cat) => (
                <motion.button
                  key={cat.label}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ duration: 0.14, ease: "easeOut" }}
                  onClick={() => onSelectCategory(cat.query)}
                  className="flex shrink-0 flex-col items-center gap-1.5 text-center"
                >
                  <span
                    className={`flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br ${cat.accent} shadow-xs ring-1 ring-black/5 sm:h-20 sm:w-20 lg:h-22 lg:w-22`}
                  >
                    <CategoryMark icon={cat.icon} className="h-9 w-9" />
                  </span>
                  <span className="text-xs font-semibold text-zinc-800">
                    {cat.label}
                  </span>
                </motion.button>
              ))}
            </div>

            <button
              type="button"
              onClick={scrollRight}
              aria-label="Scroll categories right"
              className="absolute top-6 right-0 hidden h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 opacity-0 shadow-md transition-opacity group-hover:opacity-100 sm:flex"
            >
              ›
            </button>
          </div>
        </div>
      </motion.section>
    </>
  );
}
