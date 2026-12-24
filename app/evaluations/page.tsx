import { EvaluationsClient } from "@/components/EvaluationsClient";
import {
  HISTORICAL_EVAL_RUNS,
  loadLatestEvalSummary,
} from "@/lib/eval-summary";

export default function PublicEvaluationsPage() {
  const latest = loadLatestEvalSummary();

  return (
    <EvaluationsClient latest={latest} historical={HISTORICAL_EVAL_RUNS} />
  );
}
