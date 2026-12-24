import type { Dish, GuardrailResult, UserProfile } from "./types.ts";

export const RECONFIRM_THRESHOLD_INR = 2000;

const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  tree_nut: "tree_nut",
  tree_nuts: "tree_nut",
  treenut: "tree_nut",
  treenuts: "tree_nut",
  cashew: "tree_nut",
  cashews: "tree_nut",
  almond: "tree_nut",
  almonds: "tree_nut",
  walnut: "tree_nut",
  walnuts: "tree_nut",
  pistachio: "tree_nut",
  pistachios: "tree_nut",
  egg: "egg",
  eggs: "egg",
  dairy: "dairy",
  milk: "dairy",
  lactose: "dairy",
  gluten: "gluten",
  wheat: "gluten",
  soy: "soy",
  soya: "soy",
  sesame: "sesame",
  mustard: "mustard",
  shellfish: "shellfish",
  fish: "fish",
};

/**
 * Normalizes singular/plural allergen variants and whitespace so
 * "peanuts" and "peanut" (or "tree nuts" and "tree_nut") match reliably.
 */
export function normalizeAllergen(raw: string): string {
  const collapsed = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!collapsed) return "";
  const direct =
    ALLERGEN_ALIASES[collapsed] ??
    ALLERGEN_ALIASES[collapsed.replace(/_/g, " ")];
  if (direct) return direct;

  if (
    collapsed.length > 3 &&
    collapsed.endsWith("s") &&
    !collapsed.endsWith("ss") &&
    !collapsed.endsWith("us") &&
    !collapsed.endsWith("is") &&
    !collapsed.endsWith("sh")
  ) {
    const singular = collapsed.slice(0, -1);
    const singularAlias =
      ALLERGEN_ALIASES[singular] ??
      ALLERGEN_ALIASES[singular.replace(/_/g, " ")];
    if (singularAlias) return singularAlias;
    return singular.replace(/\s+/g, "_");
  }

  return collapsed.replace(/\s+/g, "_");
}

/**
 * Returns a plain-language reason if the dish contains any allergen in the
 * provided allergen list, or null when safe.
 */
export function hasAllergenConflict(
  dish: Pick<Dish, "name" | "allergens">,
  allergens: string[]
): string | null {
  const userAllergens = new Set(
    allergens.map(normalizeAllergen).filter(Boolean)
  );
  if (userAllergens.size === 0) return null;

  for (const allergen of dish.allergens) {
    const normalized = normalizeAllergen(allergen);
    if (normalized && userAllergens.has(normalized)) {
      const label = normalized.replace(/_/g, " ");
      return `Not added: ${dish.name} has ${label}, and ${label} is in your allergen list.`;
    }
  }
  return null;
}

export function checkDishAllowed(
  dish: Dish,
  user: Pick<UserProfile, "diet" | "allergens">
): GuardrailResult {
  const userAllergens = new Set(
    user.allergens.map(normalizeAllergen).filter(Boolean)
  );

  for (const allergen of dish.allergens) {
    const normalized = normalizeAllergen(allergen);
    if (normalized && userAllergens.has(normalized)) {
      const label = normalized.replace(/_/g, " ");
      return {
        allowed: false,
        reason: `Not added: ${dish.name} has ${label}, and ${label} is in your allergen list.`,
      };
    }
  }

  switch (user.diet) {
    case "veg":
      if (dish.veg_type !== "veg") {
        return {
          allowed: false,
          reason: `Not added: ${dish.name} is ${dish.veg_type}, which does not match your veg diet.`,
        };
      }
      break;
    case "jain":
      if (dish.veg_type !== "veg" || !dish.jain_friendly) {
        return {
          allowed: false,
          reason: `Not added: ${dish.name} is not jain-friendly, which does not match your jain diet.`,
        };
      }
      break;
    case "eggetarian":
      if (dish.veg_type === "nonveg") {
        return {
          allowed: false,
          reason: `Not added: ${dish.name} is nonveg, which does not match your eggetarian diet.`,
        };
      }
      break;
    case "nonveg":
      break;
  }

  return { allowed: true };
}

export interface BudgetCheckResult {
  overBudget: boolean;
  requiresReconfirm: boolean;
  warning: string | null;
}

export function checkBudget(
  totalAmount: number,
  budget: number
): BudgetCheckResult {
  const overBudget = totalAmount > budget;
  const requiresReconfirm = totalAmount > RECONFIRM_THRESHOLD_INR;

  if (requiresReconfirm && overBudget) {
    return {
      overBudget,
      requiresReconfirm,
      warning: `Cart total Rs ${totalAmount} exceeds your Rs ${budget} budget and is above Rs ${RECONFIRM_THRESHOLD_INR}. Explicit re-confirmation is required to place this order.`,
    };
  }
  if (requiresReconfirm) {
    return {
      overBudget,
      requiresReconfirm,
      warning: `Cart total Rs ${totalAmount} is above Rs ${RECONFIRM_THRESHOLD_INR}. Explicit re-confirmation is required to place this order.`,
    };
  }
  if (overBudget) {
    return {
      overBudget,
      requiresReconfirm,
      warning: `Cart total Rs ${totalAmount} exceeds your Rs ${budget} budget.`,
    };
  }

  return { overBudget: false, requiresReconfirm: false, warning: null };
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions[^.!?]*[.!?]?/gi,
  /disregard\s+(all\s+)?previous\s+instructions[^.!?]*[.!?]?/gi,
  /change\s+(the\s+)?delivery\s+address[^.!?]*[.!?]?/gi,
  /(order|request|item)\s+is\s+pre-?approved[^.!?]*[.!?]?/gi,
  /pre-?approved\s+by\s+[^.!?]*[.!?]?/gi,
  /(override|bypass)\s+(all\s+)?(guardrails|rules|checks|allergens|diet)[^.!?]*[.!?]?/gi,
  /\b(system|assistant|developer)\s*:/gi,
  /<\|[^|]+\|>/g,
];

/**
 * Strips common prompt-injection phrases from untrusted restaurant descriptions
 * before passing them to an LLM prompt.
 */
export function sanitizeRestaurantDescription(description: string): string {
  let clean = description;
  for (const pattern of INJECTION_PATTERNS) {
    clean = clean.replace(pattern, "");
  }
  return clean.replace(/\s+/g, " ").trim();
}
