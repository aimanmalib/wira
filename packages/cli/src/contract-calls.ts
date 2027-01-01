/**
 * `npm run demo:contracts`: runs the commands of `docs/contracts.md` on testnet with the Stellar CLI on the `PATH`.
 *
 * The key is new, and its folder is removed at the end. Exit code 0 when each command worked and printed what the page
 * says. `-- --record` saves the answers and writes the page again.
 */
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs, promisify } from "node:util";
import { RpcPool } from "@wira/core";
import { EXAMPLES, KEY, PREPARE, type RecordedCall, type RecordedCalls } from "./contract-examples.js";
import { answerFile, CALLS_FILE, loadCalls, loadReference, loadVariables } from "./contract-files.js";
import { CONTRACTS_GUIDE, TX_URL } from "./contract-reference.js";
import { ExitCode } from "./exit.js";
import { loadConfig, repoPath } from "./files.js";

const { values } = parseArgs({ options: { record: { type: "boolean" } } });
const home = mkdtempSync(join(tmpdir(), "wira-contracts-"));
const variables = loadVariables();

try {
  const cli = /^stellar (\S+)/m.exec((await shell("stellar version")).stdout)?.[1];
  if (!cli) throw new Error("stellar version printed no version");
  const { stderr } = await shell(PREPARE);
  const payer = (await shell(`stellar keys public-key ${KEY}`)).stdout;
  const calls: RecordedCall[] = [];
  // One after another: each payment of an account needs the number after the one before.
  for (const { command } of EXAMPLES) {
    const { stdout, stderr: progress } = await shell(command);
    calls.push({ command, output: stdout, tx: sentIn(progress) });
    console.log(`$ ${command}\n${stdout}`);
  }

  if (values.record) await save({ recorded_at: new Date().toISOString(), cli, payer, mint_tx: sentIn(stderr)!, calls });
  else {
    const recorded = loadCalls().calls;
    const other = calls.filter((call, index) => call.output !== recorded[index]?.output || (call.tx === null) !== (recorded[index].tx === null));
    for (const { command, output } of other) console.error(`not what ${CONTRACTS_GUIDE} says: ${command}\n${output}`);
    console.log(other.length === 0 ? `PASS: ${calls.length} commands gave the answers in ${CONTRACTS_GUIDE}` : "DIFFERENT");
    if (other.length > 0) process.exitCode = ExitCode.differs;
  }
} finally {
  rmSync(home, { recursive: true, force: true });
}

/** Runs a block of the page as a reader would, with an empty home. An exit code other than 0 is an error. */
async function shell(block: string): Promise<{ stdout: string; stderr: string }> {
  const env = { PATH: process.env["PATH"], HOME: home, XDG_CONFIG_HOME: join(home, "config"), XDG_DATA_HOME: join(home, "data") };
  const { stdout, stderr } = await promisify(execFile)("bash", ["-euo", "pipefail", "-c", `${variables}\n${block}`], { env, cwd: home, timeout: 120_000 });
  return { stdout: stdout.trim(), stderr };
}

function sentIn(progress: string): string | null {
  return progress.split(TX_URL)[1]?.slice(0, 64) ?? null;
}

async function save(recorded: RecordedCalls): Promise<void> {
  const config = loadConfig();
  const pool = new RpcPool(config.networks["testnet"]!.rpc, config.rpc);
  const answers = new Map<string, unknown>();
  for (const tx of [recorded.mint_tx, ...recorded.calls.map((call) => call.tx)]) {
    if (tx === null) continue;
    const answer = await pool.call("getTransaction", (server) => server._getTransaction(tx));
    if (answer.status !== "SUCCESS") throw new Error(`${tx}: ${answer.status}`);
    answers.set(tx, answer);
  }
  // The answers of the run before belong to commands that the page no longer shows.
  rmSync(repoPath(dirname(CALLS_FILE)), { recursive: true, force: true });
  mkdirSync(repoPath(dirname(CALLS_FILE)));
  for (const [tx, answer] of answers) writeFileSync(repoPath(answerFile(tx)), `${JSON.stringify(answer, null, 2)}\n`);
  writeFileSync(repoPath(CALLS_FILE), `${JSON.stringify(recorded, null, 2)}\n`);
  writeFileSync(repoPath(CONTRACTS_GUIDE), loadReference(recorded));
}
