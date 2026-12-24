"use client";

import type { ValidationCheckItem } from "@/lib/orders";

export function ValidationChecklist({
  checks,
  addressSummary,
}: {
  checks?: ValidationCheckItem[];
  addressSummary?: string | null;
}) {
  if ((!checks || checks.length === 0) && !addressSummary) return null;

  return (
    <div
      aria-label="Checkout validation checklist"
      className="mt-3 rounded-2xl border border-[#E7DFD4] bg-[#FBF8F3] p-3.5"
    >
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B5E57]">
        Safety &amp; Budget Checks
      </p>
      <ul className="mt-2 space-y-1.5">
        {checks?.map((c) => {
          const isPass = c.status === "pass";
          const isFail = c.status === "fail";
          return (
            <li key={c.key} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#2C1810]">{c.label}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isPass
                      ? "bg-[#ECFCCB] text-[#3F6212]"
                      : isFail
                        ? "bg-red-100 text-[#D64545]"
                        : "bg-stone-200 text-stone-700"
                  }`}
                >
                  {isPass ? "✓ Pass" : isFail ? "✗ Failed" : "? Unavailable"}
                </span>
              </div>
              {c.reason && (
                <p
                  className={`mt-0.5 text-[11px] ${
                    isFail ? "text-[#D64545]" : "text-[#6B5E57]"
                  }`}
                >
                  {c.reason}
                </p>
              )}
            </li>
          );
        })}
        {addressSummary !== undefined && (
          <li className="text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#2C1810]">Address</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  addressSummary
                    ? "bg-[#ECFCCB] text-[#3F6212]"
                    : "bg-red-100 text-[#D64545]"
                }`}
              >
                {addressSummary ? "✓ Pass" : "✗ Missing"}
              </span>
            </div>
            {addressSummary && (
              <p className="mt-0.5 text-[11px] text-[#6B5E57]">
                {addressSummary}
              </p>
            )}
          </li>
        )}
      </ul>
    </div>
  );
}
