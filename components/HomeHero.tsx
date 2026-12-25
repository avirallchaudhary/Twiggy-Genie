"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { selectCityHeroDishes } from "@/lib/hero-dishes";
import type { DietType, UserProfile } from "@/lib/types";
import type { DishCardData } from "./DishCard";
import { FoodImage } from "./ui/FoodImage";

const DIET_OPTIONS: Array<{ value: DietType; label: string }> = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-veg" },
];

function SparkleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2l2.1 6.4L20.5 10.5l-6.4 2.1L12 19l-2.1-6.4L3.5 10.5l6.4-2.1L12 2zm7 14l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3z" />
    </svg>
  );
}

interface HomeHeroProps {
  city: string;
  user: UserProfile | null;
  loadingAuth?: boolean;
  dishes: DishCardData[];
  loadingFeed: boolean;
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  selectedBudget: number | undefined;
  onOpenBudget: () => void;
  mobileFolded: boolean;
  reducedMotion: boolean;
  mobileAskGenieRef?: RefObject<HTMLDivElement | null>;
}

export function HomeHero({
  city,
  user,
  loadingAuth = false,
  dishes,
  loadingFeed,
  searchInput,
  onSearchInputChange,
  selectedBudget,
  onOpenBudget,
  mobileFolded,
  reducedMotion,
  mobileAskGenieRef,
}: HomeHeroProps) {
  const router = useRouter();
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [craving, setCraving] = useState("");
  const [dietPref, setDietPref] = useState<DietType>(user?.diet ?? "veg");
  const [budgetVal, setBudgetVal] = useState<string>(
    String(user?.budget ?? 500)
  );
  const touchStartX = useRef<number | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const carouselDishes = useMemo(
    () => selectCityHeroDishes(city, dishes, 5),
    [city, dishes]
  );

  const safeIdx =
    carouselDishes.length > 0 ? activeIdx % carouselDishes.length : 0;
  const activeDish = carouselDishes[safeIdx] ?? null;

  useEffect(() => {
    if (reducedMotion || paused || carouselDishes.length <= 1) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % carouselDishes.length);
    }, 4200);
    return () => clearInterval(id);
  }, [reducedMotion, paused, carouselDishes.length]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseTemporarily = () => {
    setPaused(true);
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      setPaused(false);
    }, 5500);
  };

  const parsedBudget = (() => {
    const n = Number(budgetVal);
    return Number.isFinite(n) && n >= 50 ? Math.round(n) : 500;
  })();

  const dietLabel =
    DIET_OPTIONS.find((d) => d.value === dietPref)?.label ?? "Vegetarian";

  const buildGenieUrl = (promptOverride?: string) => {
    const basePrompt =
      promptOverride?.trim() ||
      craving.trim() ||
      `Suggest top ${dietLabel.toLowerCase()} dishes in ${city} under ₹${parsedBudget}`;
    const enriched =
      promptOverride || craving.trim()
        ? `${basePrompt} (${dietLabel}, ${city}, under ₹${parsedBudget})`
        : basePrompt;
    return `/genie?q=${encodeURIComponent(enriched)}`;
  };

  const buildBrowseUrl = () => {
    const params = new URLSearchParams({ city, maxPrice: String(parsedBudget) });
    if (dietPref === "veg") params.set("vegType", "veg");
    else if (dietPref === "jain") params.set("jain", "true");
    else if (dietPref === "eggetarian") params.set("vegType", "egg");
    return `/search?${params.toString()}`;
  };

  const stepCarousel = (delta: number) => {
    if (carouselDishes.length <= 1) return;
    pauseTemporarily();
    setActiveIdx(
      (prev) =>
        (prev + delta + carouselDishes.length) % carouselDishes.length
    );
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    pauseTemporarily();
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 36) {
      stepCarousel(dx < 0 ? 1 : -1);
    }
  };

  const renderRoundPlateStage = (compact: boolean) => {
    if ((loadingAuth || loadingFeed) && !activeDish) {
      return (
        <div
          className={`mx-auto animate-pulse rounded-full bg-white/10 ${
            compact ? "h-52 w-52" : "h-64 w-64"
          }`}
        />
      );
    }

    if (!activeDish) {
      return (
        <div
          className={`mx-auto flex items-center justify-center rounded-full border border-white/15 bg-white/5 p-6 text-center text-xs text-[#FFF7EA]/80 ${
            compact ? "h-52 w-52" : "h-64 w-64"
          }`}
        >
          Explore verified dishes in {city} with Genie AI.
        </div>
      );
    }

    const dishHref = activeDish.restaurant_id
      ? `/restaurants/${encodeURIComponent(activeDish.restaurant_id)}`
      : `/search?city=${encodeURIComponent(city)}&q=${encodeURIComponent(activeDish.name)}`;

    return (
      <div
        data-hero-plate
        data-paused={paused ? "true" : "false"}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={compact ? handleTouchStart : undefined}
        onTouchEnd={compact ? handleTouchEnd : undefined}
        className="w-full"
      >
        <div className="relative mx-auto flex flex-col items-center">
          {/* Orange Sunburst Disc */}
          <div
            className={`relative flex items-center justify-center rounded-full bg-[radial-gradient(circle,#F36B24_0%,#D95314_58%,rgba(50,23,15,0)_74%)] ${
              compact ? "h-56 w-56" : "h-72 w-72"
            }`}
          >
            {/* Subtle animated decorative food dots */}
            {!reducedMotion && (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-3 left-6 h-2.5 w-2.5 rounded-full bg-[#D7FF55]/85 animate-pulse"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-5 bottom-6 h-2 w-2 rounded-full bg-[#FFF7EA]/75 animate-pulse"
                />
              </>
            )}

            {/* Central Round Dish Plate */}
            <div
              className={`relative overflow-hidden rounded-full border-4 border-[#FFF7EA]/90 bg-[#23100A] shadow-[0_18px_38px_-10px_rgba(0,0,0,0.65)] ${
                compact ? "h-44 w-44" : "h-56 w-56"
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeDish.id}
                  initial={reducedMotion ? false : { opacity: 0.25, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0.25 }}
                  transition={{ duration: 0.26, ease: "easeOut" }}
                  className="relative h-full w-full"
                >
                  <FoodImage
                    label={activeDish.name}
                    alt={activeDish.name}
                    sizes={compact ? "176px" : "224px"}
                    priority
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            {activeDish.rating > 0 && (
              <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#D7FF55] px-2.5 py-1 text-[11px] font-extrabold text-[#32170F] shadow-sm">
                ★ {activeDish.rating.toFixed(1)}
              </span>
            )}

            <span className="absolute right-2 bottom-3 rounded-full bg-[#FFF7EA] px-2.5 py-1 text-xs font-extrabold text-[#32170F] shadow-sm">
              ₹{activeDish.price}
            </span>
          </div>

          {/* Dish Name + Restaurant Tag + Small Action Arrow */}
          <div className="mt-1 flex w-full max-w-xs items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-xs">
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-[#FFF7EA] sm:text-sm">
                {activeDish.name}
              </p>
              <p className="truncate text-[11px] font-medium text-[#FFF7EA]/80">
                {activeDish.restaurant_name || city}
              </p>
            </div>
            <Link
              href={dishHref}
              aria-label={`View ${activeDish.name} menu`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D7FF55] text-xs font-extrabold text-[#32170F] transition-transform hover:scale-105"
            >
              →
            </Link>
          </div>
        </div>

        {/* Thumbnail Carousel with Arrows */}
        {carouselDishes.length > 1 && (
          <div className="mt-2.5 flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="Previous featured dish"
              onClick={() => stepCarousel(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-[#FFF7EA] transition-colors hover:bg-[#F36B24]"
            >
              ‹
            </button>
            <div className="flex items-center gap-1.5">
              {carouselDishes.map((d, idx) => (
                <button
                  key={d.id}
                  type="button"
                  aria-label={`Show ${d.name}`}
                  onClick={() => {
                    pauseTemporarily();
                    setActiveIdx(idx);
                  }}
                  className={`relative h-8 w-8 overflow-hidden rounded-full border transition-all ${
                    idx === safeIdx
                      ? "scale-110 border-[#D7FF55] ring-2 ring-[#D7FF55]"
                      : "border-white/25 opacity-70 hover:opacity-100"
                  }`}
                >
                  <FoodImage label={d.name} alt={d.name} sizes="32px" />
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Next featured dish"
              onClick={() => stepCarousel(1)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-[#FFF7EA] transition-colors hover:bg-[#F36B24]"
            >
              ›
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderGenieCard = (mobile: boolean) => (
    <div
      ref={mobile ? mobileAskGenieRef : undefined}
      data-mobile-ask-genie={mobile ? "true" : undefined}
      className={`rounded-3xl border-t-4 border-[#F36B24] bg-[#FFF7EA] text-[#32170F] shadow-[0_20px_42px_-14px_rgba(0,0,0,0.4)] ${
        mobile ? "mt-3.5 p-4" : "p-5"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#813CE8]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#813CE8]">
          <SparkleIcon className="h-3 w-3 text-[#813CE8]" />
          ASK GENIE
        </span>
        <span className="text-[11px] font-semibold text-[#6B5E57]">
          {loadingAuth ? (
            <span className="inline-block h-3 w-14 animate-pulse rounded bg-stone-200" />
          ) : (
            city
          )}
        </span>
      </div>

      {!mobile && (
        <h2 className="mt-2 text-lg font-extrabold text-[#32170F]">
          What are you craving?
        </h2>
      )}

      <button
        type="button"
        onClick={() => setCraving("Something spicy under ₹300")}
        className="mt-2 w-full rounded-xl border border-[#F36B24]/30 bg-white px-3 py-2 text-left text-xs font-semibold text-[#32170F] transition-colors hover:border-[#F36B24]"
      >
        “Something spicy under ₹300”
      </button>

      {!mobile && (
        <input
          type="text"
          value={craving}
          onChange={(e) => setCraving(e.target.value)}
          placeholder="Or type your craving in English / Hinglish..."
          aria-label="What are you craving"
          className="mt-2 min-h-[38px] w-full rounded-xl border border-[#E7DFD4] bg-white px-3 text-xs text-[#32170F] placeholder:text-[#6B5E57] focus:border-[#813CE8] focus:outline-none"
        />
      )}

      <div className="mt-2.5 flex items-stretch gap-2 rounded-2xl border border-[#E7DFD4] bg-white p-2">
        <label className="min-w-0 flex-1 text-[10px] font-bold uppercase tracking-wide text-[#6B5E57]">
          Diet
          <select
            value={dietPref}
            onChange={(e) => setDietPref(e.target.value as DietType)}
            aria-label={mobile ? "Mobile diet preference" : "Diet preference"}
            className="mt-0.5 block w-full bg-transparent text-xs font-bold text-[#32170F] focus:outline-none"
          >
            {DIET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="my-1 w-px shrink-0 bg-[#E7DFD4]" aria-hidden="true" />

        <label className="w-24 shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#6B5E57]">
          Budget (₹)
          <input
            type="number"
            min={50}
            max={10000}
            step={50}
            value={budgetVal}
            onChange={(e) => setBudgetVal(e.target.value)}
            aria-label={
              mobile ? "Mobile budget in rupees" : "Budget in rupees"
            }
            className="mt-0.5 block w-full bg-transparent text-xs font-bold text-[#32170F] focus:outline-none"
          />
        </label>
      </div>

      <button
        type="button"
        onClick={() => router.push(buildGenieUrl())}
        className="mt-3 flex min-h-[46px] w-full items-center justify-between rounded-2xl bg-[#1A110E] px-4 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-black"
      >
        <span>Try Genie free</span>
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[#D7FF55] text-xs font-extrabold text-[#1A110E]"
        >
          →
        </span>
      </button>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs font-bold">
        <button
          type="button"
          onClick={() =>
            router.push(
              buildGenieUrl(
                `Surprise me with a safe ${dietLabel.toLowerCase()} meal in ${city} under ₹${parsedBudget}`
              )
            )
          }
          className="min-h-[34px] rounded-lg px-2 text-[#F36B24] transition-colors hover:bg-[#F36B24]/10"
        >
          Surprise me
        </button>
        <Link
          href={buildBrowseUrl()}
          className="inline-flex min-h-[34px] items-center rounded-lg px-2 text-[#32170F] transition-colors hover:bg-black/5"
        >
          Browse menus ›
        </Link>
      </div>

      <p className="mt-1.5 text-center text-[10px] font-medium text-[#6B5E57]">
        Simulated orders · No payment
      </p>
    </div>
  );

  return (
    <section className="mx-auto max-w-7xl px-3 pt-3 pb-2 sm:px-4 lg:pt-5 lg:pb-4">
      {/* DESKTOP HERO */}
      <div className="hidden rounded-[32px] bg-[#32170F] p-8 text-[#FFF7EA] shadow-[0_24px_60px_-20px_rgba(50,23,15,0.45)] lg:grid lg:grid-cols-12 lg:items-center lg:gap-7 xl:p-10">
        <div className="lg:col-span-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#D7FF55]">
            {loadingAuth ? "YOUR AI FOOD GENIE" : `YOUR AI FOOD GENIE · ${city}`}
          </span>
          <h1 className="mt-3 text-4xl font-extrabold leading-[1.08] tracking-tight text-[#FFF7EA] xl:text-[42px]">
            Hungry,{" "}
            {loadingAuth ? (
              <span className="inline-block h-9 w-40 align-middle animate-pulse rounded-xl bg-white/15" />
            ) : (
              <span className="relative inline-block text-[#D7FF55]">
                {city}?
                <svg
                  viewBox="0 0 120 10"
                  className="absolute -bottom-1.5 left-0 h-2 w-full text-[#F36B24]"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 7C34 2 84 2 118 6"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            )}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#FFF7EA]/80">
            Tell Genie your craving in English or Hinglish. Get local picks
            within your budget.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const params = new URLSearchParams({ city });
              if (searchInput.trim()) params.set("q", searchInput.trim());
              if (selectedBudget !== undefined) {
                params.set("maxPrice", String(selectedBudget));
              }
              router.push(`/search?${params.toString()}`);
            }}
            className="mt-5 flex items-center gap-2 rounded-full border border-white/15 bg-[#FFF7EA] p-1.5"
          >
            <input
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search dosa, thali, dessert..."
              aria-label="Search dishes or restaurants"
              className="min-w-0 flex-1 bg-transparent px-3 text-xs font-medium text-[#32170F] placeholder:text-[#6B5E57] focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[36px] shrink-0 rounded-full bg-[#F36B24] px-4 text-xs font-bold text-white transition-colors hover:bg-[#d85816]"
            >
              Search
            </button>
          </form>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenBudget}
              className="inline-flex min-h-[36px] items-center rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-[#FFF7EA] transition-colors hover:border-[#F36B24]"
            >
              {selectedBudget !== undefined
                ? `Budget: ≤ ₹${selectedBudget}`
                : "Filter budget"}
            </button>
            <Link
              href={`/search?city=${encodeURIComponent(city)}&vegType=veg`}
              className="inline-flex min-h-[36px] items-center rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-[#FFF7EA] transition-colors hover:border-[#D7FF55] hover:text-[#D7FF55]"
            >
              Pure Veg
            </Link>
            <Link
              href={`/search?city=${encodeURIComponent(city)}&jain=true`}
              className="inline-flex min-h-[36px] items-center rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-[#FFF7EA] transition-colors hover:border-[#D7FF55] hover:text-[#D7FF55]"
            >
              Jain
            </Link>
          </div>
        </div>

        <div className="lg:col-span-4">{renderRoundPlateStage(false)}</div>

        <div className="lg:col-span-4">{renderGenieCard(false)}</div>
      </div>

      {/* MOBILE IMMERSIVE HERO (< lg) with One-time Layered Folded-Card Transition */}
      <div className="lg:hidden [perspective:1200px]">
        <div
          data-mobile-hero-card
          data-folded={mobileFolded ? "true" : "false"}
          className={`rounded-[28px] bg-[#32170F] p-4 text-[#FFF7EA] shadow-lg transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] origin-bottom ${
            mobileFolded && !reducedMotion
              ? "[transform:perspective(1200px)_rotateX(8deg)_scale(0.93)_translateY(-14px)] opacity-85 shadow-sm"
              : "transform-none opacity-100"
          }`}
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#D7FF55]">
              YOUR AI FOOD GENIE
            </span>
            <h1 className="mt-1.5 text-[26px] font-extrabold uppercase leading-[1.08] tracking-tight text-[#FFF7EA]">
              HUNGRY,{" "}
              {loadingAuth ? (
                <span className="inline-block h-6 w-28 align-middle animate-pulse rounded-lg bg-white/15" />
              ) : (
                <span className="relative inline-block text-[#D7FF55]">
                  {city.toUpperCase()}?
                  <svg
                    viewBox="0 0 120 10"
                    className="absolute -bottom-1 left-0 h-2 w-full text-[#F36B24]"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 7C34 2 84 2 118 6"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              )}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#FFF7EA]/80">
              Tell Genie your craving in English or Hinglish. Get local picks
              within your budget.
            </p>
          </motion.div>

          <div className="mt-3">{renderRoundPlateStage(true)}</div>

          {renderGenieCard(true)}
        </div>
      </div>
    </section>
  );
}
