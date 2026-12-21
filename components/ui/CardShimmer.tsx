"use client";

import { motion } from "motion/react";

// Adapted from Aceternity UI Card Shimmer / Skeleton for light-theme loading states.
export function CardShimmerGrid({ count = 3 }: { count?: number }) {
  return (
    <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="relative overflow-hidden rounded-2xl bg-white p-2.5 shadow-2xs"
        >
          <div className="h-28 w-full rounded-xl bg-zinc-100" />
          <div className="mt-2.5 h-4 w-2/3 rounded bg-zinc-200/80" />
          <div className="mt-1.5 h-3 w-1/2 rounded bg-zinc-100" />
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/70 to-transparent"
            animate={{ x: ["-100%", "200%"] }}
            transition={{
              duration: 1.3,
              repeat: Infinity,
              ease: "easeOut",
              delay: idx * 0.1,
            }}
          />
        </div>
      ))}
    </div>
  );
}
