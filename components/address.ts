import { SUPPORTED_CITIES } from "../lib/cities.ts";

/**
 * Returns false when `address` has a standalone comma-separated city segment
 * matching a different supported city (e.g. "MG Road, Bengaluru" for "Hyderabad"),
 * while allowing street names like "Bengaluru Road, Hyderabad".
 */
export function isAddressMatchingCity(address: string, city: string): boolean {
  const trimmedAddress = address.trim();
  const trimmedCity = city.trim().toLowerCase();
  if (!trimmedAddress || !trimmedCity) return true;

  const segments = trimmedAddress
    .split(",")
    .map((segment) => segment.trim().toLowerCase())
    .filter(Boolean);

  if (segments.includes(trimmedCity)) {
    return true;
  }

  for (const supported of SUPPORTED_CITIES) {
    const c = supported.toLowerCase();
    if (c !== trimmedCity && segments.includes(c)) {
      return false;
    }
  }
  return true;
}

/**
 * Formats a delivery address with its city while avoiding duplicate city names
 * and never relabeling an address whose city segment belongs to another city.
 */
export function formatDeliveryAddress(address: string, city: string): string {
  const trimmedAddress = address.trim() || "City centre";
  const trimmedCity = city.trim();
  if (!trimmedCity) return trimmedAddress;
  const normalizedCity = trimmedCity.toLowerCase();
  const segments = trimmedAddress
    .split(",")
    .map((segment) => segment.trim().toLowerCase())
    .filter(Boolean);
  if (segments.includes(normalizedCity)) {
    return trimmedAddress;
  }
  return `${trimmedAddress}, ${trimmedCity}`;
}
