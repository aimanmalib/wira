import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readConfig, type Json } from "@wira/core";

export interface Deployed {
  contract: string;
  wasm_hash: string;
  upload_tx: string;
  deploy_tx: string;
}

/** `deployments/testnet.json` */
export interface Deployment {
  network: "testnet";
  deployer: string;
  router: Deployed;
  sample_token: Deployed;
  receiver: Deployed;
  demo?: Demo;
}

/** The recorded run of `npm run demo:testnet`. */
export interface Demo {
  /** When the router payment closed, ISO 8601. */
  recorded_at: string;
  payer: string;
  /** W address: the receiver contract plus `id`. */
  to: string;
  id: string;
  mint_tx: string;
  rejected_simulation: { ledger: number; plain: Json; muxed: Json };
  /** Smallest unit of the token, as the `routed` event reported it. */
  routed_amount: string;
  router_pay_tx: string;
  sac_pay_tx: string;
}

/** A file of the repository. This module runs from `dist/scripts/testnet`. */
const repoPath = (relative: string) => fileURLToPath(new URL(`../../../${relative}`, import.meta.url));

export const loadConfig = () => readConfig(JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")));

export const loadDeployment = () =>
  JSON.parse(readFileSync(repoPath("deployments/testnet.json"), "utf8")) as Deployment;

export const saveDeployment = (deployment: Deployment) => writeJson("deployments/testnet.json", deployment);

/** Keeps the untouched RPC answer, so the proof outlives a testnet reset. */
export function saveEvidence(hash: string, answer: unknown): void {
  mkdirSync(repoPath("deployments/testnet-evidence"), { recursive: true });
  writeJson(`deployments/testnet-evidence/${hash}.json`, answer);
}

/** A build from `fixtures/own-wasm` and the hash listed for it in `SHA256SUMS`. */
export function readOwnWasm(file: string): { code: Uint8Array; hash: string } {
  const sums = readFileSync(repoPath("fixtures/own-wasm/SHA256SUMS"), "utf8");
  const line = sums.split("\n").find((l) => l.endsWith(`  ${file}`));
  if (!line) throw new Error(`${file} is not listed in SHA256SUMS`);
  return { code: readFileSync(repoPath(`fixtures/own-wasm/${file}`)), hash: line.slice(0, 64) };
}

function writeJson(relative: string, value: unknown): void {
  writeFileSync(repoPath(relative), `${JSON.stringify(value, null, 2)}\n`);
}
