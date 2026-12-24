import fs from "node:fs";
import path from "node:path";
import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { BrandLogo } from "@/components/BrandLogo";
import { Badge } from "@/components/ui/Badge";
import { isAdminUser, stripPasswordHash, verifyToken } from "@/lib/auth";
import { findUserById } from "@/lib/store";

export const metadata: Metadata = {
  title: "Admin Evals — Twiggy Genie",
  description: "Protected evaluation metrics for Twiggy Genie developers.",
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

async function AdminEvalsContent() {
  await connection();
  const cookieStore = await cookies();
  const token = cookieStore.get("twiggy_session")?.value;
  const verified = token ? verifyToken(token) : null;
  const record = verified ? await findUserById(verified.userId) : null;
  const user = record ? stripPasswordHash(record) : null;

  if (!isAdminUser(user)) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] text-[#202020]">
        <header className="border-b border-stone-200 bg-white px-4 py-3">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <BrandLogo />
            <Link
              href="/"
              className="text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
            >
              Back to Home
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-md px-4 py-16">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-xs">
            <Badge tone="red">403 Forbidden</Badge>
            <h1 className="mt-3 text-lg font-bold text-[#202020]">
              Admin access required
            </h1>
            <p className="mt-1.5 text-xs text-[#747474]">
              Evaluation diagnostics are restricted to authorized admin
              accounts.
            </p>
            <Link
              href="/account?next=/admin/evals"
              className="mt-5 inline-flex min-h-[42px] items-center rounded-xl bg-[#202020] px-5 text-xs font-bold text-white"
            >
              Sign in as Admin
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const data = loadEvalResults();

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#202020]">
      <header className="border-b border-stone-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <Badge tone="orange">Admin Evals</Badge>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-300 px-3.5 text-xs font-semibold"
          >
            Back to App
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        {!data ? (
          <div className="rounded-xl border border-stone-200 bg-white p-6">
            <h1 className="text-lg font-bold">No evaluation runs found</h1>
            <p className="mt-1 text-xs text-[#747474]">
              Run <code>node scripts/evals.ts</code> to generate{" "}
              <code>evals/results.json</code>.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#747474]">
                    Latest Run · {data.date}
                  </p>
                  <h1 className="mt-1 text-3xl font-extrabold text-[#F26B21]">
                    {data.successRate}%{" "}
                    <span className="text-base font-semibold text-[#747474]">
                      ({data.passed} / {data.total} passed)
                    </span>
                  </h1>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div className="rounded-xl bg-[#FAF7F2] px-3.5 py-2.5">
                    <span className="block text-[#747474]">Violations</span>
                    <span className="text-base font-bold">
                      {data.violations}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FAF7F2] px-3.5 py-2.5">
                    <span className="block text-[#747474]">Avg tools</span>
                    <span className="text-base font-bold">
                      {data.avgToolCalls}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FAF7F2] px-3.5 py-2.5">
                    <span className="block text-[#747474]">Avg latency</span>
                    <span className="text-base font-bold">
                      {data.avgLatencyMs} ms
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FAF7F2] px-3.5 py-2.5">
                    <span className="block text-[#747474]">Est. cost</span>
                    <span className="text-base font-bold">
                      {data.estimatedCost}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-2xs">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#FAF7F2] text-[#747474]">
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
                    <tr key={row.id} className="hover:bg-[#FAF7F2]/60">
                      <td className="px-3.5 py-2.5 font-bold">{row.id}</td>
                      <td className="px-3.5 py-2.5 text-[#747474]">
                        {row.mode}
                      </td>
                      <td className="max-w-xs truncate px-3.5 py-2.5">
                        {row.text}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge tone={row.passed ? "green" : "red"}>
                          {row.passed ? "PASS" : "FAIL"}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5">{row.toolCalls}</td>
                      <td className="px-3.5 py-2.5">{row.latencyMs} ms</td>
                      <td className="px-3.5 py-2.5 text-[#747474]">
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

export default function AdminEvalsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] p-8 text-sm text-[#747474]">
          Checking admin access...
        </div>
      }
    >
      <AdminEvalsContent />
    </Suspense>
  );
}
