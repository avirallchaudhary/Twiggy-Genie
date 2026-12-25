/**
 * Maps a dish name (and optional fallback restaurant cuisine) to a verified
 * local food photograph under /images/food/, or returns null so FoodImage
 * renders a neutral fallback instead of an unrelated photo (e.g. Gulab Jamun
 * for Rasmalai, or Pani Puri for Kathi Roll).
 */
function matchCategoryImage(label: string): string | null {
  const lower = label.toLowerCase();

  // Dishes without a matching local photograph must use the neutral fallback.
  if (
    lower.includes("rasmalai") ||
    lower.includes("brownie") ||
    lower.includes("chikki") ||
    lower.includes("kathi") ||
    lower.includes("custard") ||
    lower.includes("halwa") ||
    lower.includes("kheer")
  ) {
    return null;
  }

  if (lower.includes("gulab") || lower.includes("jamun") || lower === "desserts") {
    return "/images/food/desserts.jpg";
  }
  if (lower.includes("biryani") || lower.includes("pulao")) {
    return "/images/food/biryani.jpg";
  }
  if (
    lower.includes("pani puri") ||
    lower.includes("golgappa") ||
    lower.includes("puchka") ||
    lower.includes("dabeli") ||
    lower.includes("bhel") ||
    lower.includes("vada pav") ||
    lower.includes("pav bhaji") ||
    lower === "street food"
  ) {
    return "/images/food/street-food.jpg";
  }
  if (
    lower.includes("south") ||
    lower.includes("dosa") ||
    lower.includes("idli") ||
    lower.includes("upma") ||
    lower.includes("vada") ||
    lower.includes("lemon rice") ||
    lower.includes("coastal")
  ) {
    return "/images/food/south-indian.jpg";
  }
  if (
    lower.includes("chinese") ||
    lower.includes("noodle") ||
    lower.includes("manchurian") ||
    lower.includes("fried rice") ||
    lower.includes("momos") ||
    lower.includes("chilli") ||
    lower.includes("kung pao") ||
    lower.includes("spring roll")
  ) {
    return "/images/food/chinese.jpg";
  }
  if (
    lower.includes("healthy") ||
    lower.includes("salad") ||
    lower.includes("quinoa") ||
    lower.includes("bowl") ||
    lower.includes("soup") ||
    lower.includes("khichdi")
  ) {
    return "/images/food/healthy.jpg";
  }
  if (
    lower.includes("seafood") ||
    lower.includes("fish") ||
    lower.includes("prawn") ||
    lower.includes("crab")
  ) {
    return "/images/food/seafood.jpg";
  }
  if (
    lower.includes("north") ||
    lower.includes("paneer") ||
    lower.includes("butter") ||
    lower.includes("naan") ||
    lower.includes("chicken") ||
    lower.includes("dal") ||
    lower.includes("roti") ||
    lower.includes("chole") ||
    lower.includes("paratha") ||
    lower.includes("rogan josh")
  ) {
    return "/images/food/north-indian.jpg";
  }

  return null;
}

const NO_PHOTO_DISHES = [
  "rasmalai",
  "brownie",
  "chikki",
  "kathi",
  "custard",
  "halwa",
  "kheer",
  "samosa",
  "tikki",
  "kachori",
  "chettinad",
  "crab",
  "upma",
  "pongal",
  "uttapam",
  "medu vada",
  "idli",
  "lemon rice",
];

export function getFoodImageSrc(
  label: string,
  fallbackLabel?: string
): string | null {
  const lower = label.toLowerCase();
  if (NO_PHOTO_DISHES.some((term) => lower.includes(term))) {
    return null;
  }

  const primary = matchCategoryImage(label);
  if (primary) return primary;

  if (fallbackLabel) {
    return matchCategoryImage(fallbackLabel);
  }

  return null;
}
