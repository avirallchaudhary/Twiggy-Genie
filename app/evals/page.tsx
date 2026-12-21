import fs from "node:fs";
import path from "node:path";
import Link from "next/link";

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
    <div className="min-h-screen bg-zinc-100 text-zinc-900">
      <header className="bg-[#131921] px-4 py-3 text-white shadow-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link
            href="/"
            className="text-lg font-bold tracking-tight text-white hover:text-orange-300"
          >
            Twiggy Genie
          </Link>
          <Link
            href="/"
            className="rounded-md border border-zinc-600 bg-[#232f3e] px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-orange-400"
          >
            Back to Chat
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        {!data ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-6 shadow-xs">
            <h1 className="text-xl font-bold text-zinc-900">
              No eval results found
            </h1>
            <p className="mt-2 text-sm text-zinc-600">
              Run <code className="rounded bg-zinc-100 px-1.5 py-0.5">node scripts/evals.ts</code>{" "}
              to generate <code className="rounded bg-zinc-100 px-1.5 py-0.5">evals/results.json</code>.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Eval Suite ({data.date})
                  </p>
                  <h1 className="mt-1 text-4xl font-bold text-orange-600">
                    {data.successRate}%{" "}
                    <span className="text-lg font-semibold text-zinc-700">
                      ({data.passed}/{data.total} passed)
                    </span>
                  </h1>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
                    <span className="block text-zinc-500">Violations</span>
                    <span className="text-sm font-bold text-zinc-900">
                      {data.violations}
                    </span>
                  </div>
                  <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
                    <span className="block text-zinc-500">Avg tools</span>
                    <span className="text-sm font-bold text-zinc-900">
                      {data.avgToolCalls}
                    </span>
                  </div>
                  <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
                    <span className="block text-zinc-500">Avg latency</span>
                    <span className="text-sm font-bold text-zinc-900">
                      {data.avgLatencyMs} ms
                    </span>
                  </div>
                  <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
                    <span className="block text-zinc-500">Est. cost</span>
                    <span className="text-sm font-bold text-zinc-900">
                      {data.estimatedCost}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-xs">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                    <th className="px-3 py-2.5 font-semibold">ID</th>
                    <th className="px-3 py-2.5 font-semibold">Mode</th>
                    <th className="px-3 py-2.5 font-semibold">Intent</th>
                    <th className="px-3 py-2.5 font-semibold">Result</th>
                    <th className="px-3 py-2.5 font-semibold">Tools</th>
                    <th className="px-3 py-2.5 font-semibold">Latency</th>
                    <th className="px-3 py-2.5 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {data.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-zinc-50">
                      <td className="px-3 py-2 font-semibold text-zinc-900">
                        {row.id}
                      </td>
                      <td className="px-3 py-2 text-zinc-600">{row.mode}</td>
                      <td className="max-w-xs truncate px-3 py-2 text-zinc-800">
                        {row.text}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-bold ${
                            row.passed
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {row.passed ? "PASS" : "FAIL"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-zinc-700">
                        {row.toolCalls}
                      </td>
                      <td className="px-3 py-2 text-zinc-700">
                        {row.latencyMs} ms
                      </td>
                      <td className="px-3 py-2 text-zinc-600">{row.reason}</td>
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
