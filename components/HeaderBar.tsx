"use client";

import Link from "next/link";
import { motion } from "motion/react";
import type { UserProfile } from "@/lib/types";

interface HeaderBarProps {
  user: UserProfile | null;
  cartCount: number;
  demoMode: boolean;
  onOpenProfile: () => void;
  onOpenCart: () => void;
}

export function HeaderBar({
  user,
  cartCount,
  demoMode,
  onOpenProfile,
  onOpenCart,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#131921] px-4 py-2.5 text-white shadow-xs">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-lg font-bold tracking-tight text-white hover:text-orange-300"
          >
            Twiggy Genie
          </Link>
          {demoMode && (
            <span className="rounded bg-zinc-700 px-2 py-0.5 text-[11px] font-medium text-zinc-200">
              Demo mode
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/evals"
            className="flex min-h-[44px] items-center rounded-md px-2.5 text-xs font-medium text-zinc-200 hover:bg-[#232f3e] hover:text-white"
          >
            Evals
          </Link>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            onClick={onOpenProfile}
            className="min-h-[44px] rounded-md border border-zinc-600 bg-[#232f3e] px-3 py-1.5 text-left text-xs text-zinc-100 transition-colors hover:border-orange-400"
          >
            {user ? (
              <span>
                {user.city} · {user.diet} · Rs {user.budget}
              </span>
            ) : (
              <span>Sign in / Demo</span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            onClick={onOpenCart}
            aria-label="Open cart"
            className="relative flex min-h-[44px] items-center gap-2 rounded-md bg-orange-500 px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-orange-600 lg:hidden"
          >
            <span>Cart</span>
            <motion.span
              key={cartCount}
              initial={{ scale: 0.7 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}
              className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-orange-600"
            >
              {cartCount}
            </motion.span>
          </motion.button>
        </div>
      </div>
    </header>
  );
}
