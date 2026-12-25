"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { buildCollectionHref, CURATED_COLLECTIONS } from "@/lib/collections";
import { CITY_HERO_TARGETS } from "@/lib/hero-dishes";
import type { Cart, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { BudgetDrawer } from "./BudgetDrawer";
import { CuisineCarousel } from "./CuisineCarousel";
import { DishCard, type DishCardData } from "./DishCard";
import { groupDishVariants } from "./dish-variants";
import { HomeHero } from "./HomeHero";
import { RestaurantCard, type RestaurantCardData } from "./RestaurantCard";
import { FoodImage } from "./ui/FoodImage";

export function HomeClient() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [city, setCity] = useState("Bengaluru");
  const [cart, setCart] = useState<Cart | null>(null);

  const [restaurants, setRestaurants] = useState<RestaurantCardData[]>([]);
  const [dishes, setDishes] = useState<DishCardData[]>([]);
  const [carouselPool, setCarouselPool] = useState<DishCardData[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);

  const [searchInput, setSearchInput] = useState("");
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<number | undefined>(
    undefined
  );
  const [toast, setToast] = useState<string | null>(null);
  const [mobileFolded, setMobileFolded] = useState(false);
  const reducedMotion = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );
  const nextSectionRef = useRef<HTMLDivElement | null>(null);
  const mobileAskGenieRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || reducedMotion) return;

    let rafId: number | null = null;
    const evaluateFold = () => {
      rafId = null;
      if (window.innerWidth >= 1024) {
        setMobileFolded(false);
        return;
      }
      if (window.scrollY <= 24) {
        setMobileFolded(false);
        return;
      }
      const card = mobileAskGenieRef.current;
      if (card) {
        const rect = card.getBoundingClientRect();
        // Hysteresis prevents flicker from the -14px fold transform:
        // fold once the ASK GENIE card scrolls above the header threshold,
        // restore when it returns well below the threshold.
        setMobileFolded((prev) => {
          if (!prev) {
            return rect.top < 72 || rect.bottom < window.innerHeight * 0.38;
          }
          return !(rect.top > 130 && rect.bottom > window.innerHeight * 0.46);
        });
        return;
      }
      const target = nextSectionRef.current;
      if (target) {
        const rect = target.getBoundingClientRect();
        setMobileFolded((prev) =>
          !prev
            ? rect.top < window.innerHeight * 0.85
            : rect.top > window.innerHeight * 0.94
        );
      }
    };

    const scheduleEvaluate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(evaluateFold);
    };

    const observer = new IntersectionObserver(scheduleEvaluate, {
      threshold: [0, 0.25, 0.5, 0.75, 1],
    });
    if (mobileAskGenieRef.current) {
      observer.observe(mobileAskGenieRef.current);
    } else if (nextSectionRef.current) {
      observer.observe(nextSectionRef.current);
    }

    window.addEventListener("scroll", scheduleEvaluate, { passive: true });
    window.addEventListener("resize", scheduleEvaluate, { passive: true });
    scheduleEvaluate();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", scheduleEvaluate);
      window.removeEventListener("resize", scheduleEvaluate);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  };

  const loadCart = useCallback(async () => {
    const res = await fetch("/api/cart");
    if (!res.ok) return;
    const json = (await res.json()) as { cart?: Cart };
    if (json.cart) setCart(json.cart);
  }, []);

  const loadCityFeed = useCallback(
    async (targetCity: string, maxPrice?: number) => {
      setLoadingFeed(true);
      try {
        const params = new URLSearchParams({
          city: targetCity,
          openOnly: "true",
        });
        if (maxPrice !== undefined) params.set("maxPrice", String(maxPrice));
        const res = await fetch(`/api/search?${params.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as {
          restaurants?: RestaurantCardData[];
          dishes?: DishCardData[];
        };
        setRestaurants((json.restaurants ?? []).slice(0, 6));
        const allDishes = json.dishes ?? [];
        const orderableDishes = allDishes.filter((d) => !d.not_orderable);
        setDishes(orderableDishes.slice(0, 6));

        const targetKeywords = CITY_HERO_TARGETS[targetCity] ?? [];
        const missingKeywords = targetKeywords.filter(
          (kw) => !allDishes.some((d) => d.name.toLowerCase().includes(kw))
        );
        if (missingKeywords.length > 0) {
          const extraLists = await Promise.all(
            missingKeywords.map(async (kw) => {
              const p = new URLSearchParams({
                city: targetCity,
                openOnly: "true",
                q: kw,
              });
              if (maxPrice !== undefined) p.set("maxPrice", String(maxPrice));
              const r = await fetch(`/api/search?${p.toString()}`);
              if (!r.ok) return [] as DishCardData[];
              const j = (await r.json()) as { dishes?: DishCardData[] };
              return (j.dishes ?? []).slice(0, 4);
            })
          );
          setCarouselPool([...extraLists.flat(), ...allDishes]);
        } else {
          setCarouselPool(allDishes);
        }
      } finally {
        setLoadingFeed(false);
      }
    },
    []
  );

  useEffect(() => {
    (async () => {
      let activeCity = "Bengaluru";
      try {
        const sessionRes = await fetch("/api/session");
        if (sessionRes.ok) {
          const json = (await sessionRes.json()) as {
            user?: UserProfile | null;
            cart?: Cart | null;
          };
          if (json.user) {
            setUser(json.user);
            activeCity = json.user.city;
            setCity(activeCity);
            if (json.cart) setCart(json.cart);
          }
        }
      } finally {
        setLoadingAuth(false);
      }
      await loadCityFeed(activeCity);
    })();
  }, [loadCart, loadCityFeed]);

  const ensureSessionForCart = async (): Promise<boolean> => {
    if (user) return true;
    router.push("/account?next=/");
    return false;
  };

  const handleAddDish = async (dish: DishCardData) => {
    if (!(await ensureSessionForCart())) return;
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", dishId: dish.id, quantity: 1 }),
    });
    const json = (await res.json()) as { cart?: Cart; error?: string };
    if (!res.ok || !json.cart) {
      showToast(json.error ?? "Could not add dish.");
      return;
    }
    setCart(json.cart);
    showToast(`Added ${dish.name} to cart.`);
  };

  const handleUpdateQty = async (dishId: string, quantity: number) => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", dishId, quantity }),
    });
    const json = (await res.json()) as { cart?: Cart; error?: string };
    if (!res.ok || !json.cart) {
      showToast(json.error ?? "Could not update cart.");
      return;
    }
    setCart(json.cart);
  };

  const cartCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const groupedDishes = groupDishVariants(dishes);

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
      <AppHeader
        user={user}
        loadingAuth={loadingAuth}
        city={city}
        cartCount={cartCount}
        cartTotal={cart?.subtotal ?? 0}
        onCityChange={(newCity, updatedUser) => {
          setCity(newCity);
          if (updatedUser) setUser(updatedUser);
          void loadCityFeed(newCity, selectedBudget);
        }}
      />

      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-2xl bg-[#2C1810] px-4 py-2.5 text-xs font-medium text-[#FBF8F3] shadow-lg">
          {toast}
        </div>
      )}

      <main className="flex-1 pb-mobile-nav">
        <HomeHero
          key={`${user?.id ?? "guest"}-${user?.diet ?? "veg"}-${user?.budget ?? 500}`}
          city={city}
          user={user}
          loadingAuth={loadingAuth}
          dishes={carouselPool.length > 0 ? carouselPool : groupedDishes.map((g) => g.dish)}
          loadingFeed={loadingFeed}
          searchInput={searchInput}
          onSearchInputChange={setSearchInput}
          selectedBudget={selectedBudget}
          onOpenBudget={() => setBudgetOpen(true)}
          mobileFolded={mobileFolded && !reducedMotion}
          reducedMotion={reducedMotion}
          mobileAskGenieRef={mobileAskGenieRef}
        />

        <div
          ref={nextSectionRef}
          data-mobile-fold-next
          className={`relative z-10 -mt-3 rounded-t-[28px] bg-[#FBF8F3] pt-2 shadow-[0_-14px_30px_-14px_rgba(50,23,15,0.2)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] lg:mt-0 lg:rounded-none lg:bg-transparent lg:pt-0 lg:shadow-none ${
            mobileFolded || reducedMotion
              ? "translate-y-0"
              : "translate-y-3 lg:translate-y-0"
          }`}
        >
          <CuisineCarousel
            city={city}
            onSelectCuisine={(cuisine) =>
              router.push(
                `/search?city=${encodeURIComponent(city)}&cuisine=${encodeURIComponent(cuisine)}`
              )
            }
          />
        </div>

        <section className="mx-auto max-w-7xl px-4 py-10">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#202020] sm:text-xl">
                Featured restaurants in {city}
              </h2>
              <p className="text-xs text-[#747474]">
                Open now with calculated delivery ETA
              </p>
            </div>
            <Link
              href={`/search?city=${encodeURIComponent(city)}&openOnly=true`}
              className="text-xs font-bold text-[#F26B21] hover:underline"
            >
              See all ›
            </Link>
          </div>

          {loadingFeed ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-60 animate-pulse rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9]"
                />
              ))}
            </div>
          ) : restaurants.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 text-sm text-[#6B5E57]">
              No open restaurants found in {city}. Try switching to Bengaluru,
              Mumbai, Delhi, Hyderabad, Pune, or Chennai.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {restaurants.map((r, idx) => (
                <motion.div
                  key={r.id}
                  className="md:!opacity-100 md:!transform-none"
                  initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : {
                          type: "spring",
                          stiffness: 280,
                          damping: 24,
                          delay: Math.min(idx * 0.06, 0.3),
                        }
                  }
                >
                  <RestaurantCard
                    restaurant={r}
                    href={`/restaurants/${encodeURIComponent(r.id)}`}
                  />
                </motion.div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#FFFDF9] px-4 py-10">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#2C1810] sm:text-xl">
                  {user ? "Recommended for your profile" : `Popular dishes in ${city}`}
                </h2>
                <p className="text-xs text-[#6B5E57]">
                  {user
                    ? `Filtered for ${user.diet} diet${user.allergens.length ? `, excluding ${user.allergens.join(", ").replace(/_/g, " ")}` : ""}`
                    : "Sign in on Account to apply personal diet and allergen filters"}
                </p>
              </div>
              <Link
                href={`/search?city=${encodeURIComponent(city)}`}
                className="text-xs font-bold text-[#EA580C] hover:underline"
              >
                Browse menu ›
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groupedDishes.map((entry) => (
                <DishCard
                  key={entry.dish.id}
                  dish={entry.dish}
                  variants={entry.variants}
                  qty={
                    cart?.items.find((i) => i.dishId === entry.dish.id)
                      ?.quantity ?? 0
                  }
                  cartItems={cart?.items}
                  userBudget={selectedBudget ?? user?.budget}
                  onAdd={handleAddDish}
                  onUpdateQty={handleUpdateQty}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-10">
          <h2 className="text-lg font-bold tracking-tight text-[#202020] sm:text-xl">
            Curated collections
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {CURATED_COLLECTIONS.map((col) => (
              <Link
                key={col.id}
                href={buildCollectionHref(col, city)}
                className="group relative h-36 overflow-hidden rounded-xl border border-stone-200 shadow-xs"
              >
                <FoodImage
                  label={col.imageLabel}
                  alt={col.title}
                  sizes="380px"
                  className="transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className="text-sm font-bold">{col.title}</p>
                  <p className="mt-0.5 text-xs text-stone-200">
                    {col.subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <AppFooter />

      {budgetOpen && (
        <BudgetDrawer
          currentBudget={selectedBudget}
          onApply={(b) => {
            setSelectedBudget(b);
            void loadCityFeed(city, b);
          }}
          onClose={() => setBudgetOpen(false)}
        />
      )}
    </div>
  );
}
