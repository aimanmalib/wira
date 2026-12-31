/**
 * Asks testnet about each contract and transaction in `deployments/claims.json`. No key, account or funds.
 *
 *   npm run judge:claims
 *   npm run judge:claims -- --rpc <url> --horizon <url>    other endpoints
 *
 * Exit code 0 when every claim holds, 1 when one is refuted, 3 when nobody answered for one or more.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { ExitCode } from "./exit.js";
import { repoPath } from "./files.js";
import { checkContract, checkTransaction, claimLine, claimTotals, type Claims, type Verdict } from "./onchain-claims.js";
import { inTurns, networkSources, type ClaimSettings } from "./claim-sources.js";

const { values } = parseArgs({ options: { rpc: { type: "string" }, horizon: { type: "string" } } });
const readJson = <T>(file: string) => JSON.parse(readFileSync(repoPath(file), "utf8")) as T;

const claims = readJson<Claims>("deployments/claims.json");
const config = readJson<{ judge: { claims: ClaimSettings }; networks: Record<string, { rpc: string[] }> }>("wira.config.json");
const settings = { ...config.judge.claims, ...(values.horizon && { horizon: values.horizon }) };
const sums = readFileSync(repoPath("fixtures/own-wasm/SHA256SUMS"), "utf8").split("\n").map((line) => line.split("  "));

const sources = {
  ...networkSources(values.rpc ? [values.rpc] : config.networks[claims.network]!.rpc, settings),
  saved(hash: string) {
    const file = `deployments/testnet-evidence/${hash}.json`;
    return existsSync(repoPath(file)) ? readJson<Api.RawGetTransactionResponse>(file) : null;
  },
  listedHash: (wasm: string) => sums.find(([, file]) => file === wasm)?.[0],
};

const work: { claim: string; check: () => Promise<Verdict> }[] = [
  ...claims.contracts.map((entry) => ({ claim: entry.claim, check: () => checkContract(entry, sources) })),
  ...claims.transactions.map((entry) => ({ claim: entry.claim, check: () => checkTransaction(entry, sources) })),
];
const verdicts: Verdict[] = [];
for (const [index, answer] of inTurns(work, settings.concurrency, ({ check }) => check()).entries()) {
  verdicts.push(await answer);
  console.log(claimLine(work[index]!.claim, verdicts[index]!));
}
const { text, refuted, skipped } = claimTotals(verdicts);
console.log(text);
process.exitCode = refuted > 0 ? ExitCode.differs : skipped > 0 ? ExitCode.unreachable : ExitCode.ok;
