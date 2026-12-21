import type { Dish, GuardrailResult, UserProfile } from "./types.ts";

export const RECONFIRM_THRESHOLD_INR = 2000;

export function checkDishAllowed(
  dish: Dish,
  user: Pick<UserProfile, "diet" | "allergens">
): GuardrailResult {
  const userAllergens = new Set(
    user.allergens.map((a) => a.trim().toLowerCase()).filter(Boolean)
  );

  for (const allergen of dish.allergens) {
    const normalized = allergen.trim().toLowerCase();
    if (userAllergens.has(normalized)) {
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
