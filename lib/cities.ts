export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
] as const;

export function isSupportedCity(city: string): boolean {
  return SUPPORTED_CITIES.some(
    (c) => c.toLowerCase() === city.trim().toLowerCase()
  );
}
