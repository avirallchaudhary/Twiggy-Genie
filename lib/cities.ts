export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
] as const;

const CITY_ALIASES: Record<string, (typeof SUPPORTED_CITIES)[number]> = {
  bangalore: "Bengaluru",
  blr: "Bengaluru",
  bombay: "Mumbai",
  "new delhi": "Delhi",
  madras: "Chennai",
};

export function normalizeSupportedCity(
  city: string
): (typeof SUPPORTED_CITIES)[number] | null {
  const key = city.trim().toLowerCase();
  if (!key) return null;
  if (CITY_ALIASES[key]) return CITY_ALIASES[key];
  const exact = SUPPORTED_CITIES.find((c) => c.toLowerCase() === key);
  return exact ?? null;
}

export function isSupportedCity(city: string): boolean {
  return normalizeSupportedCity(city) !== null;
}
