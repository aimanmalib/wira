/**
 * Checks the project from a clean clone. No key, account or funds.
 *
 *   npm run judge
 *   npm run judge -- --rpc <url>    another mainnet endpoint for the two mainnet steps
 */
import { spawn } from "node:child_process";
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
  {
    name: "every custom token of the atlas paid on mainnet now, in a simulation with these contracts",
    run: [wira, "try", "--all", ...(values.rpc ? ["--rpc", values.rpc] : [])],
    live: true,
    timeoutMs: judge.liveTimeoutMs,
  },
  {
    name: "contracts and transactions in the texts are on testnet as described",
    run: [repoPath("packages/cli/dist/judge-claims.js")],
    live: true,
    timeoutMs: judge.liveTimeoutMs,
  },
];

interface Finished {
  status: number | null;
  output: string;
  seconds: number;
}

/** Runs a step. A live one keeps its output for later, because it runs next to the offline steps. */
function start({ run, live, timeoutMs }: Step): Promise<Finished> {
  const begun = performance.now();
  const child = spawn(process.execPath, run, {
    cwd: repoPath("."),
    stdio: live ? ["ignore", "pipe", "pipe"] : "inherit",
    ...(timeoutMs && { timeout: timeoutMs }),
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream?.setEncoding("utf8").on("data", (text: string) => (output += text));
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, output, seconds: (performance.now() - begun) / 1000 }));
  });
}

// The live steps wait for the network most of the time, and each asks another network.
const live = new Map(steps.filter((step) => step.live).map((step) => [step, start(step)]));
const results: Parameters<typeof summary>[0] = [];
for (const step of steps) {
  console.log(`\n== ${step.name}`);
  const { status, output, seconds } = await (live.get(step) ?? start(step));
  process.stdout.write(output);
  results.push({ step, outcome: outcome(step, status), seconds });
}

const { text, ok } = summary(results);
console.log(`\n${text}`);
process.exitCode = ok ? 0 : 1;
