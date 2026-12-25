"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/types";
import { BrandLogo } from "./BrandLogo";
import { LocationModal } from "./LocationModal";
import { MobileBottomNav } from "./MobileBottomNav";

interface AppHeaderProps {
  user: UserProfile | null;
  loadingAuth?: boolean;
  city: string;
  cartCount: number;
  cartTotal?: number;
  onCityChange: (city: string, updatedUser?: UserProfile) => void;
  initialQuery?: string;
}

export function AppHeader({
  user,
  loadingAuth = false,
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
  const [locationOpen, setLocationOpen] = useState(false);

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
      <header className="glass-header sticky top-0 z-30 border-b border-[#E7DFD4]/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <BrandLogo responsiveCompact />

            <button
              type="button"
              onClick={() => setLocationOpen(true)}
              aria-label={`Change delivery city, currently ${city}`}
              className="flex min-h-[44px] shrink-0 flex-col justify-center rounded-xl px-2 text-left transition-colors hover:bg-[#F4EFE6] sm:px-2.5"
            >
              <span className="whitespace-nowrap text-[9px] font-bold uppercase tracking-wider text-[#EA580C] sm:text-[10px]">
                Deliver to
              </span>
              <span className="flex items-center gap-1 whitespace-nowrap text-xs font-bold text-[#2C1810]">
                {loadingAuth ? (
                  <span className="inline-block h-3.5 w-16 animate-pulse rounded bg-stone-200" />
                ) : (
                  <>
                    <span>{city}</span>
                    <span aria-hidden="true" className="text-[#6B5E57]">
                      ▾
                    </span>
                  </>
                )}
              </span>
            </button>
          </div>

          <form
            onSubmit={handleSearch}
            className="hidden min-w-0 max-w-[220px] flex-1 items-center lg:flex xl:max-w-md"
          >
            <div className="flex h-10 w-full min-w-0 items-center rounded-full border border-[#E7DFD4] bg-[#FFFDF9]/95 px-3 shadow-2xs transition-colors focus-within:border-[#EA580C] lg:h-11 lg:px-4">
              <svg
                viewBox="0 0 20 20"
                className="mr-2 h-4 w-4 shrink-0 text-[#6B5E57]"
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
                placeholder="Find a dish or restaurant"
                aria-label="Search restaurants and dishes"
                className="min-w-0 w-full bg-transparent text-xs text-[#2C1810] placeholder:text-[#6B5E57] focus:outline-none lg:text-sm"
              />
              <button
                type="submit"
                className="ml-1.5 shrink-0 rounded-full bg-[#EA580C] px-2.5 py-1 text-xs font-bold text-white transition-colors hover:bg-[#c2410c] lg:ml-2 lg:px-3.5 lg:py-1.5"
              >
                Go
              </button>
            </div>
          </form>

          <nav
            aria-label="Main navigation"
            className="flex shrink-0 items-center gap-1.5 lg:gap-2"
          >
            <div className="hidden items-center gap-1 rounded-full border border-[#E7DFD4] bg-[#FFFDF9]/90 p-1 shadow-2xs backdrop-blur-md md:inline-flex">
              <Link
                href="/"
                className={`inline-flex min-h-[34px] items-center rounded-full px-3 text-xs font-semibold transition-colors ${
                  pathname === "/"
                    ? "bg-[#D7FF55] font-bold text-[#2C1810]"
                    : "text-[#2C1810] hover:bg-[#F4EFE6]"
                }`}
              >
                Home
              </Link>

              <Link
                href="/search"
                className={`inline-flex min-h-[34px] items-center rounded-full px-3 text-xs font-semibold transition-colors ${
                  pathname === "/search"
                    ? "bg-[#D7FF55] font-bold text-[#2C1810]"
                    : "text-[#2C1810] hover:bg-[#F4EFE6]"
                }`}
              >
                Search
              </Link>

              <Link
                href="/genie"
                className={`inline-flex min-h-[34px] items-center whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
                  pathname === "/genie"
                    ? "bg-[#813CE8] font-bold text-white"
                    : "text-[#2C1810] hover:bg-violet-50 hover:text-[#813CE8]"
                }`}
              >
                Genie
              </Link>

              <Link
                href="/orders"
                className={`inline-flex min-h-[34px] items-center rounded-full px-3 text-xs font-semibold transition-colors ${
                  pathname.startsWith("/orders")
                    ? "bg-[#D7FF55] font-bold text-[#2C1810]"
                    : "text-[#2C1810] hover:bg-[#F4EFE6]"
                }`}
              >
                Orders
              </Link>
            </div>

            <Link
              href="/cart"
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-colors md:min-h-[40px] ${
                !loadingAuth && cartCount > 0
                  ? "bg-[#EA580C] text-white hover:bg-[#c2410c]"
                  : "border border-[#E7DFD4] bg-[#FFFDF9] text-[#2C1810] hover:bg-[#F4EFE6]"
              }`}
            >
              <span>Cart</span>
              {loadingAuth ? (
                <span className="inline-block h-3.5 w-6 animate-pulse rounded bg-stone-200" />
              ) : (
                <>
                  <span>({cartCount})</span>
                  {cartCount > 0 && cartTotal > 0 && (
                    <span className="hidden sm:inline">· ₹{cartTotal}</span>
                  )}
                </>
              )}
            </Link>

            <Link
              href="/account"
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors md:min-h-[40px] ${
                pathname === "/account"
                  ? "border-[#84CC16] bg-[#ECFCCB] text-[#3F6212]"
                  : "border-[#E7DFD4] bg-[#FFFDF9] text-[#2C1810] hover:border-[#D6CDC2]"
              }`}
            >
              {loadingAuth ? (
                <span className="inline-block h-3.5 w-12 animate-pulse rounded bg-stone-200" />
              ) : user ? (
                <>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2C1810] text-[10px] font-bold text-[#FBF8F3]">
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
      </header>

      <MobileBottomNav />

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
