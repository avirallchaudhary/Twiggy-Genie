/**
 * Maps a cuisine or dish name to a local food photograph under /images/food/.
 */
export function getFoodImageSrc(label: string): string {
  const lower = label.toLowerCase();

  if (lower.includes("biryani") || lower.includes("pulao")) {
    return "/images/food/biryani.jpg";
  }
  if (
    lower.includes("south") ||
    lower.includes("dosa") ||
    lower.includes("idli") ||
    lower.includes("upma") ||
    lower.includes("vada") ||
    lower.includes("lemon rice")
  ) {
    return "/images/food/south-indian.jpg";
  }
  if (
    lower.includes("chinese") ||
    lower.includes("noodle") ||
    lower.includes("manchurian") ||
    lower.includes("fried rice") ||
    lower.includes("momos")
  ) {
    return "/images/food/chinese.jpg";
  }
  if (
    lower.includes("street") ||
    lower.includes("chaat") ||
    lower.includes("puri") ||
    lower.includes("samosa") ||
    lower.includes("vada pav") ||
    lower.includes("pav bhaji")
  ) {
    return "/images/food/street-food.jpg";
  }
  if (
    lower.includes("healthy") ||
    lower.includes("salad") ||
    lower.includes("quinoa") ||
    lower.includes("bowl") ||
    lower.includes("soup")
  ) {
    return "/images/food/healthy.jpg";
  }
  if (
    lower.includes("dessert") ||
    lower.includes("sweet") ||
    lower.includes("jamun") ||
    lower.includes("halwa") ||
    lower.includes("kheer") ||
    lower.includes("chikki") ||
    lower.includes("cake")
  ) {
    return "/images/food/desserts.jpg";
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
    lower.includes("roti")
  ) {
    return "/images/food/north-indian.jpg";
  }

  return "/images/food/north-indian.jpg";
}
