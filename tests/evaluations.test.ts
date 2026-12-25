import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HISTORICAL_EVAL_RUNS,
  loadLatestEvalSummary,
} from "../lib/eval-summary.ts";

describe("public evaluation dashboard data", () => {
  it("loads genuine saved evaluation results without fabricating 100% or live Gemini costs", () => {
    const summary = loadLatestEvalSummary();
    assert.equal(summary.total, 55);
    assert.equal(summary.passed, 54);
    assert.equal(summary.failed, 1);
    assert.ok(summary.successRate < 100);
    assert.equal(summary.rows.length, 55);

    const liveGemini = HISTORICAL_EVAL_RUNS.find((r) =>
      r.label.includes("Live Gemini")
    );
    assert.ok(liveGemini);
    assert.equal(liveGemini.passed, 9);
    assert.equal(liveGemini.total, 10);
    assert.equal(liveGemini.estimatedCost, "Not measured");
  });
});
