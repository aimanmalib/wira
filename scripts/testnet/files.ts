import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readConfig, type Json, type SavedMeasurement } from "@wira/core";

export interface Deployed {
  contract: string;
  wasm_hash: string;
  upload_tx: string;
  deploy_tx: string;
}

/** The factory deploys a second build itself, at each deposit address, so that code has to be on the network too. */
export interface DeployedFactory extends Deployed {
  deposit_wasm_hash: string;
  deposit_upload_tx: string;
}

export interface DeployedTwinFactory extends Deployed {
  twin_wasm_hash: string;
  twin_upload_tx: string;
}

/** The contracts in `deployments/testnet.json`, with their build in `fixtures/own-wasm`. */
export const BUILDS = {
  router: "router.wasm",
  sample_token: "sample_legacy_token.wasm",
  receiver: "omnibus_demo.wasm",
  sample_muxed_token: "sample_muxed_token.wasm",
  deposit_factory: "deposit_factory.wasm",
  twin_factory: "twin_factory.wasm",
};
export const DEPOSIT_BUILD = "deposit.wasm";
export const TWIN_BUILD = "twin.wasm";
export type Part = keyof typeof BUILDS;

/** The recorded runs and the opened twin, with the contracts each one used. */
const RUNS = {
  demo: ["router", "sample_token", "receiver"],
  comparison: ["router", "sample_token", "receiver", "sample_muxed_token"],
  deposit_demo: ["deposit_factory", "sample_token", "receiver"],
  sample_twin: ["twin_factory", "sample_token"],
  twin_demo: ["twin_factory", "sample_token"],
} satisfies Record<string, Part[]>;

/** `deployments/testnet.json` */
export interface Deployment extends Record<Part, Deployed> {
  network: "testnet";
  deployer: string;
  deposit_factory: DeployedFactory;
  twin_factory: DeployedTwinFactory;
  /** The twin of `sample_token`. */
  sample_twin?: SampleTwin;
  demo?: Demo;
  comparison?: Comparison;
  deposit_demo?: DepositDemo;
  twin_demo?: TwinDemo;
}

export interface SampleTwin {
  contract: string;
  token: string;
  open_tx: string;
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

/** The recorded run of `npm run compare:testnet`: a payment with an id straight to the token after the change. */
export interface Comparison {
  recorded_at: string;
  payer: string;
  to: string;
  id: string;
  amount: string;
  pay_tx: string;
}

/** The recorded run of `npm run demo:deposit`: two payments to one deposit address, each moved on by a third account. */
export interface DepositDemo {
  /** When the first `sweep` closed, ISO 8601. */
  recorded_at: string;
  payer: string;
  /** Called `sweep`. */
  sweeper: string;
  /** W address: the receiver contract plus `id`. */
  to: string;
  id: string;
  /** C address that belongs to `to`. */
  deposit: string;
  mint_tx: string;
  /** Oldest first. Amounts are in the smallest unit of the token, fees in stroops. */
  payments: { amount: string; pay_tx: string; pay_ledger: number; sweep_tx: string; sweep_ledger: number; sweep_fee: string }[];
}

/** The recorded run of `npm run demo:twin`: a plain `transfer` of the twin of the sample token to an M address. */
export interface TwinDemo {
  /** When the payment closed, ISO 8601. */
  recorded_at: string;
  payer: string;
  /** M address: the deployer's account plus `id`. */
  to: string;
  id: string;
  /** Smallest unit of the token. */
  amount: string;
  mint_tx: string;
  pay_tx: string;
  pay_ledger: number;
  /** In stroops. */
  pay_fee: string;
}

/** What the twin factory answered for a few contracts. The unit tests compute the same without a node. */
export interface TwinAddresses {
  network_passphrase: string;
  factory: string;
  addresses: { contract: string; twin: string }[];
}

export const saveTwinAddresses = (saved: TwinAddresses) => writeJson("fixtures/twin-addresses.json", saved);

/**
 * The deployment with one contract replaced. A recorded run that used the old one is dropped.
 *
 * The file names one deployer, so another key may not replace a single contract.
 */
export function withContract(deployment: Deployment, deployer: string, part: Part, deployed: Deployed): Deployment {
  if (deployer !== deployment.deployer) throw new Error(`the other contracts were deployed by ${deployment.deployer}`);
  const next: Deployment = { ...deployment, [part]: deployed };
  for (const run of Object.keys(RUNS) as (keyof typeof RUNS)[]) {
    if ((RUNS[run] as Part[]).includes(part)) delete next[run];
  }
  return next;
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

/** A measurement on testnet, in the form of the ones in `fixtures/`. `wira verify --offline` derives it again. */
export function saveMeasurement(part: Part, measurement: SavedMeasurement): void {
  mkdirSync(repoPath("fixtures/testnet"), { recursive: true });
  writeFileSync(repoPath(`fixtures/testnet/${part}.json`), `${JSON.stringify(measurement, null, 1)}\n`);
}

/** A build from `fixtures/own-wasm` and the hash listed for it in `SHA256SUMS`. */
export function readOwnWasm(file: string): { code: Uint8Array; hash: string } {
  const sums = readFileSync(repoPath("fixtures/own-wasm/SHA256SUMS"), "utf8");
  const line = sums.split("\n").find((l) => l.endsWith(`  ${file}`));
  if (!line) throw new Error(`${file} is not listed in SHA256SUMS`);
  return { code: readFileSync(repoPath(`fixtures/own-wasm/${file}`)), hash: line.slice(0, 64) };
}

/** The address of a token stands on its own line, because secret scanners take a value right after the word "token" for a key. */
function writeJson(relative: string, value: unknown): void {
  const text = JSON.stringify(value, null, 2).replace(/^( *"token":) (?="C[A-Z2-7]{55}")/gm, "$1\n        ");
  writeFileSync(repoPath(relative), `${text}\n`);
}
