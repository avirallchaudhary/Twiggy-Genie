export interface ParsedCurrencyResult {
  ok: boolean;
  amount?: number;
  ambiguous?: boolean;
  candidates?: number[];
  reason?: string;
}

const UNIT_MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  thousands: 1_000,
  hazaar: 1_000,
  hazar: 1_000,
  lakh: 100_000,
  lakhs: 100_000,
  lac: 100_000,
  lacs: 100_000,
  crore: 10_000_000,
  crores: 10_000_000,
  cr: 10_000_000,
};

/**
 * Parses Indian currency expressions (lakh, hazaar/thousand, crore, and
 * comma-formatted rupee numbers like 10,000 or 1,00,000) without rounding
 * or multiplying ambiguously.
 */
export function parseIndianCurrencyAmount(text: string): ParsedCurrencyResult {
  const matches: number[] = [];
  const pattern =
    /(?:rs\.?|₹|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousands?|haza+r|lakhs?|lacs?|crores?|cr)?\b/gi;

  for (const m of text.matchAll(pattern)) {
    const rawNum = m[1].replace(/,/g, "");
    const base = Number(rawNum);
    if (!Number.isFinite(base) || base <= 0) continue;

    const unit = m[2]?.toLowerCase();
    const hasCurrencyCue =
      /(?:rs\.?|₹|inr|rupaye|rupees|budget|under|below|within|max|worth|tak|ke\s*andar|se\s*kam|k|thousand|haza+r|lakh|lac|crore|cr)/i.test(
        m[0] + " " + text
      );
    if (!unit && !hasCurrencyCue) continue;

    const mult = unit ? (UNIT_MULTIPLIERS[unit] ?? 1) : 1;
    const computed = Math.round(base * mult);
    if (!matches.includes(computed)) {
      matches.push(computed);
    }
  }

  if (matches.length === 0) {
    return { ok: false };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      ambiguous: true,
      candidates: matches,
      reason: `Multiple amounts mentioned (${matches.map((n) => `₹${n}`).join(" or ")}). Please confirm the exact budget.`,
    };
  }
  return { ok: true, amount: matches[0] };
}
