"use client";

import { motion } from "motion/react";

const STARTER_CARDS = [
  {
    title: "Bengaluru me veg biryani dhundho",
    subtitle: "Try in Hinglish",
  },
  {
    title: "Something light under 300",
    subtitle: "Under your budget",
  },
  {
    title: "Mera usual order repeat karo",
    subtitle: "Repeat my usual",
  },
];

interface HeroSectionProps {
  onSelectPrompt: (prompt: string) => void;
}

export function HeroSection({ onSelectPrompt }: HeroSectionProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className="shrink-0 border-b border-zinc-200 bg-gradient-to-b from-orange-50/90 via-amber-50/40 to-white px-4 py-3.5"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-3 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-5">
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            Order food by talking to Genie
          </h1>
          <p className="mt-0.5 text-xs text-zinc-600 sm:text-sm">
            Diet, allergen, and budget rules checked on every dish.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 rounded-xl border border-orange-200/80 bg-white p-2 shadow-xs sm:grid-cols-3 lg:col-span-7">
          {STARTER_CARDS.map((card) => (
            <motion.button
              key={card.title}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.14, ease: "easeOut" }}
              onClick={() => onSelectPrompt(card.title)}
              className="flex min-h-[44px] flex-col justify-center rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-left transition-shadow hover:border-orange-400 hover:bg-orange-50/60 hover:shadow-xs"
            >
              <span className="text-[11px] font-semibold text-orange-600">
                {card.subtitle}
              </span>
              <span className="mt-0.5 line-clamp-1 text-xs font-medium text-zinc-800">
                {card.title}
              </span>
            </motion.button>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
