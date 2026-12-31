import { Spec } from "@stellar/stellar-sdk/contract";
import { classify, type Basis, type Verdict } from "./classify.js";
import { transferSignature } from "./contract.js";
import { field } from "./json.js";
import { errorMessage } from "./rpc.js";
import { readTransferSpec, type StaticEvidence } from "./spec.js";

/** The bytes are not a contract build whose `transfer` can be judged. */
export class WasmError extends Error {
  override readonly name = "WasmError";
}

/** What a build says before it is deployed. The fields that also exist in a token record mean the same here. */
export interface WasmReport {
  static: StaticEvidence;
  /** Name of the destination of `transfer`. SEP-41 leaves it open, and a wallet may look for one name. */
  parameter: string;
  /** One answer for W and M: both reach `transfer` as the same declared type. */
  verdict: Extract<Verdict, "accepts_static" | "rejects_static">;
  basis: Extract<Basis, "spec">;
}

/** Judges a contract build by its spec alone. The code is not run, so nothing here says what happens to the id. */
export function readWasm(code: Uint8Array): WasmReport {
  const signature = transferSignature(functions(code));
  const spec = readTransferSpec([signature]);
  if (spec.to_type === null) throw new WasmError("The contract has no transfer with a destination");
  const { verdict } = classify({ kind: "custom", static: spec }, null, 0n);
  if (verdict !== "accepts_static" && verdict !== "rejects_static") {
    throw new WasmError(`transfer(${spec.transfer_params.join(", ")}) is not the transfer of a standard token`);
  }
  const inputs = field(signature, "inputs");
  return { static: spec, parameter: String(field(Array.isArray(inputs) ? inputs[1] : null, "name")), verdict, basis: "spec" };
}

function functions(code: Uint8Array): unknown {
  try {
    return Spec.fromWasm(Buffer.from(code)).funcs();
  } catch (error) {
    throw new WasmError(`Not a contract build with a spec: ${errorMessage(error)}`);
  }
}
