import { Spec } from "@stellar/stellar-sdk/contract";
import { field, toPlain, type Json } from "./json.js";
import { ContractNotFoundError, errorCode, type RpcPool } from "./rpc.js";

export type PublishedContract =
  | { kind: "sac"; wasm_hash: null; transfer_spec: null }
  /** `transfer_spec` is null when the contract has no `transfer` function. */
  | { kind: "custom"; wasm_hash: string; transfer_spec: Json };

/**
 * Reads what a contract publishes about itself.
 *
 * The code is parsed in memory for its spec and dropped. Only the `transfer` signature is returned.
 */
export async function readContract(pool: RpcPool, contract: string): Promise<PublishedContract> {
  const instance = await pool.call("getLedgerEntries", async (server) => {
    try {
      return await server.getContractInstance(contract);
    } catch (error) {
      if (errorCode(error) === 404) throw new ContractNotFoundError(`No contract at ${contract} on this network`);
      throw error;
    }
  });
  const { executable } = instance;
  if (executable.type === "contractExecutableStellarAsset") {
    return { kind: "sac", wasm_hash: null, transfer_spec: null };
  }
  const hash =
    executable.type === "contractExecutableWasm"
      ? executable.value.value
      : await pool.call("getLedgerEntries", (server) => server.getExternalRefWasmHash(executable.externalRef));
  const code = await pool.call("getLedgerEntries", (server) => server.getContractWasmByHash(hash));
  return {
    kind: "custom",
    wasm_hash: Buffer.from(hash).toString("hex"),
    transfer_spec: transferSignature(Spec.fromWasm(code).funcs()),
  };
}

/** The `transfer` entry of a spec, reduced to its name and parameters. */
export function transferSignature(funcs: unknown): Json {
  const list = toPlain(funcs);
  const transfer = Array.isArray(list) ? list.find((f) => field(f, "name") === "transfer") : undefined;
  const inputs = field(transfer, "inputs");
  if (!Array.isArray(inputs)) return null;
  return {
    name: "transfer",
    inputs: inputs.map((input) => ({ name: field(input, "name") ?? null, type: field(input, "type") ?? null })),
  };
}
