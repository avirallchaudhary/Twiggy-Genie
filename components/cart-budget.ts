import type { ValidationCheckItem } from "../lib/orders.ts";

/**
 * Derives the over-budget rupee amount from authoritative server validation
 * checks, falling back to the client profile budget only before server checks load.
 */
export function deriveOverBudgetBy(
  subtotal: number,
  validationChecks: ValidationCheckItem[],
  fallbackBudget?: number
): number {
  const budgetCheck = validationChecks.find((c) => c.key === "budget");
  if (budgetCheck) {
    if (budgetCheck.status !== "fail") return 0;
    const match = /exceeds your Rs (\d+) budget/i.exec(budgetCheck.reason ?? "");
    if (match) {
      return Math.max(0, subtotal - Number(match[1]));
    }
    return 1;
  }
  return fallbackBudget !== undefined
    ? Math.max(0, subtotal - fallbackBudget)
    : 0;
}
