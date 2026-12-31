/** `wira check --wasm <file>`: a contract that is built but not deployed yet, judged by its spec. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { WasmError, errorMessage, printable, readWalletConfig, readWasm, type WalletConfig, type WasmReport } from "@wira/core";
import { label } from "./describe.js";
import { ExitCode, UsageError } from "./exit.js";
import { repoPath } from "./files.js";
import type { Flags } from "./flags.js";

const NOTES = {
  rejects_static: "A payment to an M or W address will fail, because transfer takes a plain address.",
  accepts_static: "Whether the event names the id, the spec cannot say. Deploy to testnet and run wira check there.",
};

export function runCheckWasm(file: string, args: string[], flags: Flags): number {
  if (args.length > 0) throw new UsageError("Expected a token contract or --wasm <file>, not both");
  // The exit code already says what --fail-on would, and the rest is about a deployed contract.
  const unused = Object.keys(flags).find((flag) => flag !== "wasm" && flag !== "json");
  if (unused) throw new UsageError(`--wasm reads a file and does not take --${unused}`);

  const code = readBuild(file);
  const report = judge(file, code);
  const hash = wasmHash(code);
  console.log(flags.json ? JSON.stringify({ wasm_hash: hash, ...report }, null, 2) : describeWasm(file, hash, report));
  return report.verdict === "accepts_static" ? ExitCode.ok : ExitCode.refuses;
}

/** The hash a network lists for this code once it is uploaded. */
export function wasmHash(code: Uint8Array): string {
  return createHash("sha256").update(code).digest("hex");
}

/** The wallet decides by the name alone: it does not read the type, and SEP-41 allows any name. */
export function nameNote(parameter: string, wallet: Pick<WalletConfig, "name" | "version" | "parameter">): string {
  const app = `${wallet.name} ${wallet.version}`;
  return parameter === wallet.parameter
    ? `${app} finds the name it looks for, so it offers a customer number.`
    : `${app} offers no customer number. It looks for the name ${wallet.parameter}.`;
}

const loadWalletSettings = () => readWalletConfig(JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")));

export function describeWasm(file: string, hash: string, { static: spec, parameter, verdict, basis }: WasmReport, wallet = loadWalletSettings()): string {
  return [
    `file       ${printable(file)}`,
    `wasm hash  ${hash}`,
    "",
    `W address  ${label(verdict, basis)}`,
    `M address  ${label(verdict, basis)}`,
    "",
    `spec       transfer(${spec.transfer_params.join(", ")})`,
    `parameter  ${printable(parameter)}: ${nameNote(parameter, wallet)}`,
    "note       Read from the spec in the file. The contract was not run.",
    `note       ${NOTES[verdict]}`,
  ].join("\n");
}

function readBuild(file: string): Buffer {
  try {
    return readFileSync(file);
  } catch (error) {
    throw new WasmError(`Cannot read the file: ${errorMessage(error)}`);
  }
}

function judge(file: string, code: Buffer): WasmReport {
  try {
    return readWasm(code);
  } catch (error) {
    if (error instanceof WasmError) throw new WasmError(`${printable(file)}: ${error.message}`);
    throw error;
  }
}
