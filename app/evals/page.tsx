import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Eval Dashboard — Twiggy Genie",
  description:
    "Automated MCP and guardrail evaluation metrics for Twiggy Genie.",
};

interface EvalRow {
  id: string;
  mode: string;
  text: string;
  passed: boolean;
  reason: string;
  toolCalls: number;
  violations: number;
  latencyMs: number;
}

interface EvalResults {
  date: string;
  total: number;
  passed: number;
  successRate: number;
  violations: number;
  avgToolCalls: number;
  avgLatencyMs: number;
  estimatedCost: string;
  rows: EvalRow[];
}

function loadEvalResults(): EvalResults | null {
  const filePath = path.join(process.cwd(), "evals", "results.json");
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as EvalResults;
  } catch {
    return null;
  }
}

export default function EvalsPage() {
  const data = loadEvalResults();

  return (
    <div className="min-h-screen bg-[#fcfaf7] text-stone-900">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-stone-900 hover:text-orange-600"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-orange-600 text-xs font-bold text-white">
                TG
              </span>
              <span>Twiggy Genie</span>
            </Link>
            <Badge tone="neutral">Eval Suite</Badge>
          </div>

          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-semibold text-stone-800 hover:border-orange-500 hover:text-orange-700"
          >
            Back to App
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        {!data ? (
          <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
            <h1 className="text-xl font-bold text-stone-900">
              No eval results found
            </h1>
            <p className="mt-2 text-sm text-stone-600">
              Run{" "}
              <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs">
                node scripts/evals.ts
              </code>{" "}
              to generate{" "}
              <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs">
                evals/results.json
              </code>
              .
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Evaluation Run · {data.date}
                  </p>
                  <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-orange-600">
                    {data.successRate}%{" "}
                    <span className="text-base font-semibold text-stone-600">
                      ({data.passed} / {data.total} passed)
                    </span>
                  </h1>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div className="rounded-lg border border-stone-200 bg-[#f6f3ee] px-3.5 py-2.5">
                    <span className="block text-stone-500">Violations</span>
                    <span className="mt-0.5 block text-base font-bold text-stone-900">
                      {data.violations}
                    </span>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-[#f6f3ee] px-3.5 py-2.5">
                    <span className="block text-stone-500">Avg tool calls</span>
                    <span className="mt-0.5 block text-base font-bold text-stone-900">
                      {data.avgToolCalls}
                    </span>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-[#f6f3ee] px-3.5 py-2.5">
                    <span className="block text-stone-500">Avg latency</span>
                    <span className="mt-0.5 block text-base font-bold text-stone-900">
                      {data.avgLatencyMs} ms
                    </span>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-[#f6f3ee] px-3.5 py-2.5">
                    <span className="block text-stone-500">Est. LLM cost</span>
                    <span className="mt-0.5 block text-base font-bold text-stone-900">
                      {data.estimatedCost}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-xs">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#f6f3ee] text-stone-600">
                    <th className="px-3.5 py-3 font-semibold">ID</th>
                    <th className="px-3.5 py-3 font-semibold">Channel</th>
                    <th className="px-3.5 py-3 font-semibold">Intent</th>
                    <th className="px-3.5 py-3 font-semibold">Status</th>
                    <th className="px-3.5 py-3 font-semibold">Tools</th>
                    <th className="px-3.5 py-3 font-semibold">Latency</th>
                    <th className="px-3.5 py-3 font-semibold">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {data.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-stone-50">
                      <td className="px-3.5 py-2.5 font-semibold text-stone-900">
                        {row.id}
                      </td>
                      <td className="px-3.5 py-2.5 text-stone-600">
                        {row.mode}
                      </td>
                      <td className="max-w-xs truncate px-3.5 py-2.5 text-stone-800">
                        {row.text}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge tone={row.passed ? "green" : "red"}>
                          {row.passed ? "PASS" : "FAIL"}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5 text-stone-700">
                        {row.toolCalls}
                      </td>
                      <td className="px-3.5 py-2.5 text-stone-700">
                        {row.latencyMs} ms
                      </td>
                      <td className="px-3.5 py-2.5 text-stone-600">
                        {row.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
