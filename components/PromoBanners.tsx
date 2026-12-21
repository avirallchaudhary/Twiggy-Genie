"use client";

import { motion } from "motion/react";
import { CategoryMark } from "./CategoryRow";

export function PromoBanners() {
  return (
    <section className="border-b border-zinc-200 bg-white px-4 py-3">
      <div className="mx-auto flex max-w-7xl gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0">
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          className="flex min-w-[280px] shrink-0 items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3 text-white shadow-xs sm:min-w-0"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-orange-100">
              Built-in Guardrails
            </p>
            <p className="mt-0.5 text-sm font-bold leading-snug">
              Genie checks every dish for your diet and allergies
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
            <CategoryMark icon="leaf" className="h-6 w-6 text-white" />
          </span>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          className="flex min-w-[280px] shrink-0 items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-stone-900 to-stone-800 px-4 py-3 text-white shadow-xs sm:min-w-0"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-orange-300">
              Voice &amp; Chat
            </p>
            <p className="mt-0.5 text-sm font-bold leading-snug">
              Order by talking, in Hinglish or English
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15">
            <CategoryMark icon="bowl" className="h-6 w-6 text-orange-300" />
          </span>
        </motion.div>
      </div>
    </section>
  );
}
