/**
 * Maps a dish name (and optional fallback restaurant cuisine) to a local food
 * photograph under /images/food/. Dish-name category always takes priority over
 * restaurant cuisine so a dessert at a Biryani restaurant still shows desserts.
 */
function matchCategoryImage(label: string): string | null {
  const lower = label.toLowerCase();

  if (
    lower.includes("dessert") ||
    lower.includes("sweet") ||
    lower.includes("jamun") ||
    lower.includes("halwa") ||
    lower.includes("kheer") ||
    lower.includes("chikki") ||
    lower.includes("cake") ||
    lower.includes("rasmalai") ||
    lower.includes("custard") ||
    lower.includes("brownie")
  ) {
    return "/images/food/desserts.jpg";
  }
  if (
    lower.includes("biryani") ||
    lower.includes("pulao") ||
    lower.includes("jeera rice")
  ) {
    return "/images/food/biryani.jpg";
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
    lower.includes("street") ||
    lower.includes("chaat") ||
    lower.includes("puri") ||
    lower.includes("samosa") ||
    lower.includes("vada pav") ||
    lower.includes("pav bhaji") ||
    lower.includes("dabeli") ||
    lower.includes("kathi")
  ) {
    return "/images/food/street-food.jpg";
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

export function getFoodImageSrc(label: string, fallbackLabel?: string): string {
  const primary = matchCategoryImage(label);
  if (primary) return primary;

  if (fallbackLabel) {
    const fallback = matchCategoryImage(fallbackLabel);
    if (fallback) return fallback;
  }

  return "/images/food/north-indian.jpg";
}
