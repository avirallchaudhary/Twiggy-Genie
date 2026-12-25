import { getFoodImageSrc } from "./food-images.ts";

export const CITY_HERO_TARGETS: Record<string, string[]> = {
  Bengaluru: ["dosa", "biryani"],
  Hyderabad: ["biryani"],
  Mumbai: ["vada pav", "pav bhaji"],
  Delhi: ["chole bhature", "butter chicken"],
  Chennai: ["dosa", "filter coffee"],
  Pune: ["misal pav"],
};

export interface HeroDishCandidate {
  id: string;
  name: string;
  not_orderable?: boolean;
}

/**
 * Selects up to `maxCount` unique, orderable dishes with genuinely matching
 * local photographs, prioritizing city-signature dishes first.
 */
export function selectCityHeroDishes<T extends HeroDishCandidate>(
  city: string,
  dishes: T[],
  maxCount = 5
): T[] {
  const eligible = dishes.filter(
    (d) => !d.not_orderable && Boolean(getFoodImageSrc(d.name))
  );

  const selected: T[] = [];
  const seenIds = new Set<string>();
  const seenBaseNames = new Set<string>();

  const tryPick = (dish: T) => {
    const baseName = dish.name.replace(/\s*\([^)]*\)\s*/g, "").trim().toLowerCase();
    if (seenIds.has(dish.id) || seenBaseNames.has(baseName)) return false;
    seenIds.add(dish.id);
    seenBaseNames.add(baseName);
    selected.push(dish);
    return true;
  };

  const keywords = CITY_HERO_TARGETS[city] ?? [];
  for (const kw of keywords) {
    if (selected.length >= maxCount) break;
    const match = eligible.find(
      (d) => d.name.toLowerCase().includes(kw) && !seenIds.has(d.id)
    );
    if (match) tryPick(match);
  }

  for (const dish of eligible) {
    if (selected.length >= maxCount) break;
    tryPick(dish);
  }

  return selected;
}
