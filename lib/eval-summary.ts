import fs from "node:fs";
import path from "node:path";

export interface EvalResultRow {
  id: string;
  mode: string;
  text: string;
  passed: boolean;
  reason: string;
  toolCalls: number;
  violations: number;
  latencyMs: number;
}

export interface EvalRunSummary {
  date: string;
  total: number;
  passed: number;
  failed: number;
  successRate: number;
  violations: number;
  avgToolCalls: number;
  avgLatencyMs: number;
  estimatedCost: string;
  rows: EvalResultRow[];
}

export interface HistoricalRunSnapshot {
  label: string;
  total: number;
  passed: number;
  failed: number;
  successRate: number;
  avgToolCalls: number | string;
  avgLatencyMs: number | string;
  estimatedCost: string;
  notes: string;
}

export const HISTORICAL_EVAL_RUNS: HistoricalRunSnapshot[] = [
  {
    label: "40-Intent Contest Sample Evaluation (MCP + Guided)",
    total: 40,
    passed: 39,
    failed: 1,
    successRate: 97.5,
    avgToolCalls: "Not measured",
    avgLatencyMs: "Not measured",
    estimatedCost: "Rs 0 (demo/MCP mode)",
    notes: "Single failure was Intent #34 (0 veg tree-nut-free dishes <= Rs 150 in open Hyderabad restaurants).",
  },
  {
    label: "Initial Live Gemini Evaluation (gemini-2.5-flash)",
    total: 10,
    passed: 9,
    failed: 1,
    successRate: 90.0,
    avgToolCalls: 3.4,
    avgLatencyMs: 20568,
    estimatedCost: "Not measured",
    notes: "Separate live Gemini API evaluation run; kept distinct from offline/MCP runs.",
  },
];

export function loadLatestEvalSummary(): EvalRunSummary {
  const filePath = path.join(process.cwd(), "evals", "results.json");
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
    date: string;
    total: number;
    passed: number;
    successRate: number;
    violations: number;
    avgToolCalls: number;
    avgLatencyMs: number;
    estimatedCost?: string;
    rows: EvalResultRow[];
  };

  return {
    date: raw.date,
    total: raw.total,
    passed: raw.passed,
    failed: Math.max(0, raw.total - raw.passed),
    successRate: raw.successRate,
    violations: raw.violations,
    avgToolCalls: raw.avgToolCalls,
    avgLatencyMs: raw.avgLatencyMs,
    estimatedCost: raw.estimatedCost ?? "Not measured",
    rows: raw.rows ?? [],
  };
}
