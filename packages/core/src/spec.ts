import { field, toPlain, type Json } from "./json.js";

/** How `transfer` declares its destination, the second parameter. */
export type DestinationType = "address" | "muxed_address" | "other";

/** What the contract's published interface says about `transfer`. */
export interface StaticEvidence {
  /** Parameter types in order; empty when the contract has no `transfer`. */
  transfer_params: string[];
  /** Null when there is no second parameter. */
  to_type: DestinationType | null;
  /** Exactly (address, address or muxed_address, i128). */
  sep41_shape: boolean;
}

/**
 * Reads the `transfer` signature from the functions of a contract spec (`Spec.funcs()`, or its recorded JSON).
 *
 * The destination is found by position, because tokens name it differently (`to`, `to_muxed`).
 */
export function readTransferSpec(funcs: unknown): StaticEvidence {
  const list = toPlain(funcs);
  const transfer = Array.isArray(list) ? list.find((f) => field(f, "name") === "transfer") : undefined;
  const inputs = field(transfer, "inputs");
  const params = Array.isArray(inputs) ? inputs.map((input) => typeName(field(input, "type"))) : [];
  const [from, to, amount] = params;
  const muxable = to === "address" || to === "muxed_address";
  return {
    transfer_params: params,
    to_type: to === undefined ? null : muxable ? to : "other",
    sep41_shape: params.length === 3 && from === "address" && muxable && amount === "i128",
  };
}

/** Simple types are strings; composite ones are objects with one key, such as `{ "option": … }`. */
function typeName(type: Json | undefined): string {
  if (typeof type === "string") return type;
  if (typeof type === "object" && type !== null && !Array.isArray(type)) {
    return Object.keys(type)[0] ?? "unknown";
  }
  return "unknown";
}
