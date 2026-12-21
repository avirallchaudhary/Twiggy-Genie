"use client";

import Link from "next/link";

interface MobileBottomNavProps {
  activeTab: "order" | "genie";
  cartCount: number;
  onSelectTab: (tab: "order" | "genie") => void;
  onOpenCart: () => void;
}

export function MobileBottomNav({
  activeTab,
  cartCount,
  onSelectTab,
  onOpenCart,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-md lg:hidden"
    >
      <div className="grid grid-cols-4">
        <button
          type="button"
          onClick={() => onSelectTab("order")}
          className={`flex min-h-[52px] flex-col items-center justify-center text-[11px] font-semibold ${
            activeTab === "order" ? "text-orange-600" : "text-zinc-500"
          }`}
        >
          <span>Order</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("genie")}
          className={`flex min-h-[52px] flex-col items-center justify-center text-[11px] font-semibold ${
            activeTab === "genie" ? "text-orange-600" : "text-zinc-500"
          }`}
        >
          <span>Genie</span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className="relative flex min-h-[52px] flex-col items-center justify-center text-[11px] font-semibold text-zinc-600"
        >
          <span>Cart</span>
          {cartCount > 0 && (
            <span className="mt-0.5 rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">
              {cartCount}
            </span>
          )}
        </button>

        <Link
          href="/evals"
          className="flex min-h-[52px] flex-col items-center justify-center text-[11px] font-semibold text-zinc-500"
        >
          <span>Evals</span>
        </Link>
      </div>
    </nav>
  );
}
