/** The files that `docs/contracts.md` and its examples are made of. */
import { readFileSync } from "node:fs";
import { exampleVariables, type RecordedCalls } from "./contract-examples.js";
import { buildOf, CONTRACT_PAGES, contractReference, type ContractSource } from "./contract-reference.js";
import { loadConfig, repoPath } from "./files.js";

export const CALLS_FILE = "deployments/contract-calls/calls.json";
/** The untouched RPC answer, so the proof outlives a testnet reset. */
export const answerFile = (tx: string) => `deployments/contract-calls/${tx}.json`;

export const loadCalls = () => JSON.parse(readFileSync(repoPath(CALLS_FILE), "utf8")) as RecordedCalls;

export const loadContracts = (): ContractSource[] =>
  CONTRACT_PAGES.map((page) => ({
    ...page,
    wasm: readFileSync(repoPath(`fixtures/own-wasm/${buildOf(page.crate)}`)),
    rust: readFileSync(repoPath(`contracts/${page.crate}/src/lib.rs`), "utf8"),
  }));

export function loadVariables(): string {
  type Contract = { contract: string };
  const deployment = JSON.parse(readFileSync(repoPath("deployments/testnet.json"), "utf8")) as
    { deployer: string } & Record<"deposit_factory" | "twin_factory" | "sample_twin" | "router" | "sample_token", Contract>;
  return exampleVariables({
    passphrase: loadConfig().networks["testnet"]!.passphrase,
    recipient: deployment.deployer,
    factory: deployment.deposit_factory.contract,
    twinFactory: deployment.twin_factory.contract,
    twin: deployment.sample_twin.contract,
    router: deployment.router.contract,
    token: deployment.sample_token.contract,
  });
}

export const loadReference = (calls = loadCalls()) => contractReference(loadContracts(), loadVariables(), calls);
