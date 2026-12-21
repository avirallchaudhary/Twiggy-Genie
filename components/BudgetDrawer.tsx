"use client";

import { useState } from "react";
import { motion } from "motion/react";

const BUDGET_PRESETS = [50, 100, 150, 200, 300, 500, 1000];

interface BudgetDrawerProps {
  currentBudget: number | undefined;
  onApply: (budget: number | undefined) => void;
  onClose: () => void;
}

export function BudgetDrawer({
  currentBudget,
  onApply,
  onClose,
}: BudgetDrawerProps) {
  const [selected, setSelected] = useState<string>(
    currentBudget !== undefined ? String(currentBudget) : ""
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(selected);
    if (!selected.trim() || !Number.isFinite(num) || num <= 0) {
      onApply(undefined);
    } else {
      onApply(Math.floor(num));
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select maximum budget"
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="w-full max-w-md rounded-t-2xl border border-stone-200 bg-white p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <h2 className="text-base font-bold text-[#202020]">
            Maximum dish budget
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-[#747474] hover:bg-stone-100"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <p className="text-xs font-semibold text-[#747474]">
              Quick presets
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {BUDGET_PRESETS.map((preset) => {
                const active = Number(selected) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSelected(String(preset))}
                    className={`min-h-[40px] rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                      active
                        ? "border-[#F26B21] bg-[#F26B21] text-white"
                        : "border-stone-200 bg-[#FAF7F2] text-[#202020] hover:border-[#F26B21]"
                    }`}
                  >
                    ₹{preset}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block text-xs font-semibold text-[#202020]">
            Custom maximum price (₹)
            <input
              type="number"
              min={1}
              max={10000}
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              placeholder="Enter amount (e.g. 250)"
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm text-[#202020] focus:border-[#F26B21] focus:outline-none"
            />
          </label>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onApply(undefined);
                onClose();
              }}
              className="min-h-[44px] flex-1 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-[#202020] hover:bg-stone-50"
            >
              Reset
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-xl bg-[#F26B21] text-sm font-semibold text-white hover:bg-[#dc5b16]"
            >
              Apply
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
