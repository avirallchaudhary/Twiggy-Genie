"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/types";
import { BrandLogo } from "./BrandLogo";
import { LocationModal } from "./LocationModal";

const PLACEHOLDERS = [
  "Search 'masala dosa'",
  "Search 'biryani'",
  "Search 'paneer'",
];

interface AppHeaderProps {
  user: UserProfile | null;
  city: string;
  cartCount: number;
  cartTotal?: number;
  onCityChange: (city: string, updatedUser?: UserProfile) => void;
  initialQuery?: string;
}

export function AppHeader({
  user,
  city,
  cartCount,
  cartTotal = 0,
  onCityChange,
  initialQuery = "",
}: AppHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [queryDraft, setQueryDraft] = useState<{ base: string; value: string }>({
    base: initialQuery,
    value: initialQuery,
  });
  const query = queryDraft.base === initialQuery ? queryDraft.value : initialQuery;
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [locationOpen, setLocationOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % PLACEHOLDERS.length);
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setQueryDraft({ base: trimmed, value: trimmed });
    const params = new URLSearchParams();
    if (trimmed) params.set("q", trimmed);
    params.set("city", city);
    router.push(`/search?${params.toString()}`);
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <div className="shrink-0">
              <BrandLogo />
            </div>

            <button
              type="button"
              onClick={() => setLocationOpen(true)}
              className="flex min-h-[40px] min-w-0 flex-col justify-center rounded-lg px-1.5 text-left transition-colors hover:bg-[#FAF7F2] sm:px-2.5"
            >
              <span className="whitespace-nowrap text-[9px] font-bold uppercase tracking-wider text-[#F26B21] sm:text-[10px]">
                Deliver to
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-[#202020]">
                <span className="truncate">{city}</span>
                <span aria-hidden="true" className="shrink-0 text-[#747474]">
                  ▾
                </span>
              </span>
            </button>
          </div>

          <form
            onSubmit={handleSearch}
            className="hidden max-w-md flex-1 items-center md:flex"
          >
            <div className="flex h-10 w-full items-center rounded-xl border border-stone-200 bg-[#FAF7F2] px-3 transition-colors focus-within:border-[#F26B21] focus-within:bg-white">
              <svg
                viewBox="0 0 20 20"
                className="mr-2 h-4 w-4 shrink-0 text-[#747474]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="6" />
                <path d="m14 14 4 4" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) =>
                  setQueryDraft({ base: initialQuery, value: e.target.value })
                }
                placeholder={PLACEHOLDERS[placeholderIdx]}
                aria-label="Search restaurants and dishes"
                className="w-full bg-transparent text-sm text-[#202020] placeholder:text-[#747474] focus:outline-none"
              />
              <button
                type="submit"
                className="ml-2 rounded-lg bg-[#F26B21] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#dc5b16]"
              >
                Go
              </button>
            </div>
          </form>

          <nav
            aria-label="Main navigation"
            className="flex shrink-0 items-center gap-1.5 sm:gap-2"
          >
            <Link
              href="/search"
              className={`hidden min-h-[40px] items-center rounded-lg px-2.5 text-xs font-semibold sm:inline-flex ${
                pathname === "/search"
                  ? "bg-orange-50 text-[#F26B21]"
                  : "text-[#202020] hover:bg-[#FAF7F2]"
              }`}
            >
              Search
            </Link>

            <Link
              href="/genie"
              className={`hidden min-h-[40px] items-center rounded-lg px-2.5 text-xs font-semibold sm:inline-flex ${
                pathname === "/genie"
                  ? "bg-orange-50 text-[#F26B21]"
                  : "text-[#202020] hover:bg-[#FAF7F2]"
              }`}
            >
              Genie AI
            </Link>

            <Link
              href="/orders"
              className={`hidden min-h-[40px] items-center rounded-lg px-2.5 text-xs font-semibold md:inline-flex ${
                pathname.startsWith("/orders")
                  ? "bg-orange-50 text-[#F26B21]"
                  : "text-[#202020] hover:bg-[#FAF7F2]"
              }`}
            >
              My Orders
            </Link>

            <Link
              href="/cart"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
                cartCount > 0
                  ? "bg-[#F26B21] text-white hover:bg-[#dc5b16]"
                  : "bg-[#FAF7F2] text-[#202020] hover:bg-stone-200"
              }`}
            >
              <span>Cart</span>
              <span>({cartCount})</span>
              {cartCount > 0 && cartTotal > 0 && (
                <span className="hidden sm:inline">· ₹{cartTotal}</span>
              )}
            </Link>

            <Link
              href="/account"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold ${
                pathname === "/account"
                  ? "border-[#F26B21] bg-orange-50 text-[#F26B21]"
                  : "border-stone-200 bg-white text-[#202020] hover:border-stone-300"
              }`}
            >
              {user ? (
                <>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#202020] text-[10px] font-bold text-white">
                    {(user.name || user.email || "U")[0].toUpperCase()}
                  </span>
                  <span className="hidden sm:inline">
                    {user.name || "Account"}
                  </span>
                </>
              ) : (
                <span className="whitespace-nowrap">Sign in</span>
              )}
            </Link>
          </nav>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="flex items-center justify-around border-t border-stone-100 bg-white px-2 py-1.5 sm:hidden"
        >
          {[
            { href: "/", label: "Home", active: pathname === "/" },
            { href: "/search", label: "Search", active: pathname === "/search" },
            { href: "/genie", label: "Genie AI", active: pathname === "/genie" },
            {
              href: "/orders",
              label: "My Orders",
              active: pathname.startsWith("/orders"),
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                item.active
                  ? "bg-orange-50 text-[#F26B21]"
                  : "text-[#57534e] hover:text-[#202020]"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      {locationOpen && (
        <LocationModal
          user={user}
          currentCity={city}
          onClose={() => setLocationOpen(false)}
          onSelectCity={(newCity, updatedUser) => {
            onCityChange(newCity, updatedUser);
            setLocationOpen(false);
          }}
        />
      )}
    </>
  );
}
