/**
 * Checks the project from a clean clone. No key, account or funds.
 *
 *   npm run judge
 *   npm run judge -- --rpc <url>    another mainnet endpoint for the live step
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { repoPath } from "./files.js";
import { outcome, summary, type Step } from "./judge-report.js";

const { values } = parseArgs({ options: { rpc: { type: "string" } } });
const { judge } = JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")) as {
  judge: { tokens: string[]; liveTimeoutMs: number };
};
const wira = repoPath("packages/cli/dist/main.js");

const steps: Step[] = [
  { name: "unit tests", run: [repoPath("node_modules/vitest/vitest.mjs"), "run", "--reporter=dot"] },
  { name: "recorded measurements give the same verdicts", run: [wira, "verify", "--offline"] },
  { name: "figures in the texts agree with the atlas", run: [repoPath("packages/cli/dist/check-numbers.js")] },
  {
    name: `${judge.tokens.length} atlas tokens measured again on mainnet`,
    run: [wira, "verify", ...judge.tokens, ...(values.rpc ? ["--rpc", values.rpc] : [])],
    live: true,
    timeoutMs: judge.liveTimeoutMs,
  },
];

const results = steps.map((step) => {
  console.log(`\n== ${step.name}`);
  const start = performance.now();
  const { status, error } = spawnSync(process.execPath, step.run, {
    cwd: repoPath("."),
    stdio: "inherit",
    ...(step.timeoutMs && { timeout: step.timeoutMs }),
  });
  if (error && (error as NodeJS.ErrnoException).code !== "ETIMEDOUT") throw error;
  return { step, outcome: outcome(step, status), seconds: (performance.now() - start) / 1000 };
});

const { text, ok } = summary(results);
console.log(`\n${text}`);
process.exitCode = ok ? 0 : 1;
