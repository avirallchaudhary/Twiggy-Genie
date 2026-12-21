"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import type { UserProfile } from "@/lib/types";

const SEARCH_PLACEHOLDERS = [
  "Search 'biryani'",
  "Search 'masala dosa'",
  "Search 'paneer'",
];

interface HeaderBarProps {
  user: UserProfile | null;
  cartCount: number;
  cartTotal: number;
  demoMode: boolean;
  onOpenProfile: () => void;
  onOpenCart: () => void;
  onFocusChat: () => void;
  onHeaderSearch: (query: string) => void;
}

export function HeaderBar({
  user,
  cartCount,
  cartTotal,
  demoMode,
  onOpenProfile,
  onOpenCart,
  onFocusChat,
  onHeaderSearch,
}: HeaderBarProps) {
  const [headerQuery, setHeaderQuery] = useState("");
  const [placeholderIdx, setPlaceholderIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % SEARCH_PLACEHOLDERS.length);
    }, 2600);
    return () => clearInterval(timer);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!headerQuery.trim()) {
      onFocusChat();
      return;
    }
    onHeaderSearch(headerQuery.trim());
    setHeaderQuery("");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 px-4 py-2.5 text-stone-900 backdrop-blur-xs">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-zinc-900 hover:text-orange-600"
          >
            <svg
              viewBox="0 0 28 28"
              className="h-7 w-7 shrink-0"
              aria-hidden="true"
            >
              <rect width="28" height="28" rx="7" fill="#f97316" />
              <path d="M7 14h14a7 7 0 0 1-14 0Z" fill="#ffffff" />
              <path
                d="M11 10c0-1.5 1-2 1-3M14 10c0-1.5 1-2 1-3M17 10c0-1.5 1-2 1-3"
                stroke="#ffffff"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span className="hidden sm:inline">Twiggy Genie</span>
          </Link>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            onClick={onOpenProfile}
            className="flex min-h-[44px] flex-col justify-center rounded-lg px-2 text-left transition-colors hover:bg-zinc-100"
          >
            <span className="text-[11px] font-bold uppercase tracking-wide text-orange-600">
              Deliver to {user?.city ?? "Bengaluru"}
            </span>
            <span className="text-xs text-zinc-600">
              {user
                ? `${user.diet} · Rs ${user.budget} cap`
                : "Tap to sign in or demo"}
            </span>
          </motion.button>

          {demoMode && (
            <span className="hidden rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 xl:inline">
              Demo
            </span>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="hidden max-w-lg flex-1 items-center md:flex"
        >
          <div className="flex h-11 w-full items-center rounded-xl border border-zinc-200 bg-zinc-100 px-3 transition-colors focus-within:border-orange-500 focus-within:bg-white">
            <svg
              viewBox="0 0 20 20"
              className="mr-2 h-4 w-4 shrink-0 text-zinc-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="6" />
              <path d="m14 14 4 4" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              value={headerQuery}
              onFocus={onFocusChat}
              onChange={(e) => setHeaderQuery(e.target.value)}
              placeholder={SEARCH_PLACEHOLDERS[placeholderIdx]}
              className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          <Link
            href="/evals"
            className="flex min-h-[44px] items-center rounded-lg px-2.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
          >
            Evals
          </Link>

          <motion.button
            id="header-cart-badge"
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            onClick={onOpenCart}
            aria-label="Open cart"
            className={`flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
              cartCount > 0
                ? "bg-orange-500 text-white shadow-xs hover:bg-orange-600"
                : "bg-zinc-100 text-zinc-500 hover:bg-zinc-200"
            }`}
          >
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M3 3h2l2 10h9l2-7H6" strokeLinejoin="round" />
              <circle cx="8" cy="17" r="1.3" fill="currentColor" />
              <circle cx="15" cy="17" r="1.3" fill="currentColor" />
            </svg>
            {cartCount > 0 ? (
              <motion.span
                key={`${cartCount}-${cartTotal}`}
                initial={{ scale: 0.85 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
              >
                {cartCount} {cartCount === 1 ? "item" : "items"} · Rs {cartTotal}
              </motion.span>
            ) : (
              <span>My Cart</span>
            )}
          </motion.button>
        </div>
      </div>
    </header>
  );
}
