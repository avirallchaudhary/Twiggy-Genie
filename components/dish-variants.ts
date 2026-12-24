import type { DishCardData } from "./DishCard";

export interface DishVariantOption {
  label: "Regular" | "Large";
  dish: DishCardData;
}

export interface GroupedDishEntry {
  dish: DishCardData;
  variants?: DishVariantOption[];
}

const VARIANT_SUFFIX_RE = /\s*\((Regular|Large)\)\s*$/i;

export function groupDishVariants(dishes: DishCardData[]): GroupedDishEntry[] {
  const byKey = new Map<
    string,
    { regular?: DishCardData; large?: DishCardData; others: DishCardData[] }
  >();
  const order: string[] = [];

  for (const d of dishes) {
    const match = VARIANT_SUFFIX_RE.exec(d.name);
    const suffix = match?.[1]?.toLowerCase();
    const baseName = d.name.replace(VARIANT_SUFFIX_RE, "").trim();
    const key = `${d.restaurant_id ?? "r"}::${baseName.toLowerCase()}`;

    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = { others: [] };
      byKey.set(key, bucket);
      order.push(key);
    }

    if (suffix === "large") {
      if (!bucket.large || d.price > bucket.large.price) {
        bucket.large = d;
      }
    } else if (suffix === "regular" || !match) {
      if (!bucket.regular || d.price < bucket.regular.price) {
        bucket.regular = d;
      }
    } else {
      bucket.others.push(d);
    }
  }

  const result: GroupedDishEntry[] = [];
  for (const key of order) {
    const bucket = byKey.get(key)!;
    if (bucket.regular && bucket.large && bucket.large.price > bucket.regular.price) {
      const displayDish: DishCardData = {
        ...bucket.regular,
        name: bucket.regular.name.replace(/\s*\(Regular\)\s*$/i, "").trim(),
      };
      result.push({
        dish: displayDish,
        variants: [
          { label: "Regular", dish: bucket.regular },
          { label: "Large", dish: bucket.large },
        ],
      });
    } else {
      if (bucket.regular) result.push({ dish: bucket.regular });
      if (bucket.large) result.push({ dish: bucket.large });
    }
    for (const o of bucket.others) {
      result.push({ dish: o });
    }
  }
  return result;
}

const FAV_STORAGE_KEY = "twiggy_fav_restaurants";
const FAV_EVENT = "twiggy-fav-change";
const EMPTY_FAVS: string[] = [];
let cachedRawFavs: string | null = null;
let cachedFavList: string[] = EMPTY_FAVS;

export function loadFavouriteRestaurantIds(): string[] {
  if (typeof window === "undefined") return EMPTY_FAVS;
  try {
    const raw = window.localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) {
      cachedRawFavs = null;
      cachedFavList = EMPTY_FAVS;
      return EMPTY_FAVS;
    }
    if (raw === cachedRawFavs) return cachedFavList;
    const parsed = JSON.parse(raw);
    cachedRawFavs = raw;
    cachedFavList = Array.isArray(parsed) ? parsed.map(String) : EMPTY_FAVS;
    return cachedFavList;
  } catch {
    return EMPTY_FAVS;
  }
}

export function getFavouritesServerSnapshot(): string[] {
  return EMPTY_FAVS;
}

export function subscribeFavourites(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(FAV_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(FAV_EVENT, handler);
  };
}

export function toggleFavouriteRestaurantId(id: string): string[] {
  const current = loadFavouriteRestaurantIds();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(FAV_STORAGE_KEY, serialized);
      cachedRawFavs = serialized;
      cachedFavList = next;
      window.dispatchEvent(new Event(FAV_EVENT));
    } catch {
      // Ignore storage quota failures
    }
  }
  return next;
}
