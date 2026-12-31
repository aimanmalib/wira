import { ExitCode } from "./exit.js";

export interface Step {
  name: string;
  /** Arguments for Node: a script and what follows it. */
  run: string[];
  /** Needs the network. Without an answer the step is skipped, and the offline steps still count. */
  live?: boolean;
  timeoutMs?: number;
}

export type Outcome = "passed" | "failed" | "skipped";

/** `status` is null when the step was stopped, which happens only at its time limit. */
export function outcome(step: Step, status: number | null): Outcome {
  if (status === ExitCode.ok) return "passed";
  return step.live && (status === ExitCode.unreachable || status === null) ? "skipped" : "failed";
}

/** The last lines of `npm run judge` and its exit code. */
export function summary(results: { step: Step; outcome: Outcome; seconds: number }[]): { text: string; ok: boolean } {
  const rows = results.map(({ step, outcome, seconds }) => `${outcome.padEnd(8)}  ${step.name}, ${seconds.toFixed(1)} s`);
  const count = (wanted: Outcome) => results.filter(({ outcome }) => outcome === wanted).length;
  const run = results.length - count("skipped");
  // Nothing run is not a pass.
  const ok = run > 0 && count("failed") === 0;
  if (count("skipped") > 0) {
    rows.push(`LIVE SKIPPED (no Stellar endpoint answered in time${ok ? "; every offline step passed" : ""})`);
  }
  rows.push(`${ok ? "PASS" : "FAIL"} ${count("passed")}/${run}`);
  return { text: rows.join("\n"), ok };
}
