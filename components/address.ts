/**
 * Formats a delivery address with its city while avoiding duplicate city names
 * (for example, "MG Road, Bengaluru" + "Bengaluru").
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
