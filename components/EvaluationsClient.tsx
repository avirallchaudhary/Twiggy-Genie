"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type {
  HISTORICAL_EVAL_RUNS,
  loadLatestEvalSummary,
} from "@/lib/eval-summary";
import type { Cart, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";

type EvalSummary = ReturnType<typeof loadLatestEvalSummary>;
type EvalCaseRow = EvalSummary["rows"][number];
type HistoricalEvalRun = (typeof HISTORICAL_EVAL_RUNS)[number];

export function EvaluationsClient({
  latest,
  historical,
}: {
  latest: EvalSummary;
  historical: HistoricalEvalRun[];
}) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [city, setCity] = useState("Bengaluru");
  const [cartCount, setCartCount] = useState(0);
  const [cartTotal, setCartTotal] = useState(0);

  const [statusFilter, setStatusFilter] = useState<"all" | "pass" | "fail">("all");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/session");
        if (!res.ok) return;
        const json = (await res.json()) as {
          user?: UserProfile | null;
          cart?: Cart | null;
        };
        if (json.user) {
          setUser(json.user);
          setCity(json.user.city);
          if (json.cart) {
            setCartCount(
              json.cart.items.reduce((sum, item) => sum + item.quantity, 0)
            );
            setCartTotal(json.cart.subtotal);
          }
        }
      } catch {
        // Public page remains usable without session
      }
    })();
  }, []);

  const modes = Array.from(new Set(latest.rows.map((r) => r.mode)));

  const filteredRows: EvalCaseRow[] = latest.rows.filter((row) => {
    if (statusFilter === "pass" && !row.passed) return false;
    if (statusFilter === "fail" && row.passed) return false;
    if (modeFilter !== "all" && row.mode !== modeFilter) return false;
    if (
      query.trim() &&
      !row.text.toLowerCase().includes(query.trim().toLowerCase()) &&
      !row.reason.toLowerCase().includes(query.trim().toLowerCase()) &&
      !String(row.id).includes(query.trim())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
      <AppHeader
        user={user}
        city={city}
        cartCount={cartCount}
        cartTotal={cartTotal}
        onCityChange={(newCity, updatedUser) => {
          setCity(newCity);
          if (updatedUser) setUser(updatedUser);
        }}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8">
        <Link
          href="/"
          className="inline-block text-xs font-semibold text-[#6B5E57] hover:text-[#EA580C]"
        >
          ‹ Back to Home
        </Link>

        <section className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
            Guardrails &amp; Benchmarks
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#2C1810]">
            Public Evaluation Dashboard
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6B5E57]">
            Measures task completion, dietary/allergen constraint adherence,
            confirmation safety, prompt-injection resistance, tool usage, and
            latency across the 120-restaurant / 3,000-dish dataset. Offline MCP
            and live Gemini runs are reported separately.
          </p>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-[#2C1810]">
              Latest Saved Suite (MCP + Guided Chat)
            </h2>
            <span className="text-xs font-medium text-[#6B5E57]">
              Last run date: {latest.date}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[
              ["Total Cases", String(latest.total)],
              ["Passed", String(latest.passed)],
              ["Failed", String(latest.failed)],
              ["Success Rate", `${latest.successRate}%`],
              ["Violations", String(latest.violations)],
              ["Avg Tool Calls", String(latest.avgToolCalls)],
              ["Avg Latency", `${latest.avgLatencyMs} ms`],
              ["Est. Cost", latest.estimatedCost],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-3.5 shadow-2xs"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B5E57]">
                  {label}
                </p>
                <p className="mt-1 text-base font-extrabold text-[#2C1810]">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[#2C1810]">
            Historical Benchmark Runs (Kept Separate)
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {historical.map((run) => (
              <div
                key={run.label}
                className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-5 shadow-2xs"
              >
                <h3 className="text-sm font-bold text-[#2C1810]">
                  {run.label}
                </h3>
                <p className="mt-1 text-xs text-[#6B5E57]">{run.notes}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-[#6B5E57]">Passed</dt>
                    <dd className="font-bold">
                      {run.passed}/{run.total} ({run.successRate}%)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6B5E57]">Avg Tools</dt>
                    <dd className="font-bold">{run.avgToolCalls}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6B5E57]">Avg Latency</dt>
                    <dd className="font-bold">
                      {typeof run.avgLatencyMs === "number"
                        ? `${run.avgLatencyMs} ms`
                        : run.avgLatencyMs}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6B5E57]">Cost</dt>
                    <dd className="font-bold">{run.estimatedCost}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DFD4] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#2C1810]">
              Case-by-Case Breakdown ({filteredRows.length} of{" "}
              {latest.rows.length} cases)
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter cases..."
                aria-label="Filter evaluation cases"
                className="min-h-[38px] rounded-full border border-[#E7DFD4] bg-[#FBF8F3] px-3.5 text-xs text-[#2C1810] placeholder:text-[#6B5E57] focus:border-[#EA580C] focus:outline-none"
              />

              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                aria-label="Filter by evaluation mode"
                className="min-h-[38px] rounded-full border border-[#E7DFD4] bg-[#FFFDF9] px-3 text-xs font-semibold text-[#2C1810]"
              >
                <option value="all">All modes</option>
                {modes.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              {(["all", "pass", "fail"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[38px] rounded-full border px-3 text-xs font-semibold uppercase ${
                    statusFilter === st
                      ? "border-[#84CC16] bg-[#ECFCCB] text-[#3F6212]"
                      : "border-[#E7DFD4] bg-[#FFFDF9] text-[#6B5E57]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FBF8F3] text-[#6B5E57]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">ID</th>
                  <th className="px-4 py-2.5 font-semibold">Mode</th>
                  <th className="px-4 py-2.5 font-semibold">Intent</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Tools</th>
                  <th className="px-4 py-2.5 font-semibold">Latency</th>
                  <th className="px-4 py-2.5 font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DFD4]/60">
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2.5 font-mono">#{row.id}</td>
                    <td className="px-4 py-2.5">{row.mode}</td>
                    <td className="max-w-xs px-4 py-2.5 text-[#2C1810]">
                      {row.text}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          row.passed
                            ? "bg-[#ECFCCB] text-[#3F6212]"
                            : "bg-red-50 text-[#D64545]"
                        }`}
                      >
                        {row.passed ? "PASS" : "FAIL"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">{row.toolCalls}</td>
                    <td className="px-4 py-2.5">{row.latencyMs} ms</td>
                    <td className="max-w-sm px-4 py-2.5 text-[#6B5E57]">
                      {row.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <AppFooter />
    </div>
  );
}
