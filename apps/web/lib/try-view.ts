import type { Verdict } from "@wira/core/classify";
import type { TryAnswer } from "./try-answer";

const words = (name: string) => name.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");

/** The error of a contract as the atlas has it: `{"wasm_vm":"invalid_action"}` is `Error(WasmVm, InvalidAction)`. */
export function errorLabel(error: string): string {
  const [kind, code] = Object.entries(JSON.parse(error) as Record<string, string | number>)[0]!;
  return `Error(${words(kind)}, ${typeof code === "number" ? `#${code}` : words(code)})`;
}

/** Which way names the customer: the token itself, both contracts of this repository, one of them, or none. */
export type TryWay = "token" | "both" | "deposit" | "twin" | "none";

/** The answer as two signs, as they stand for the tokens elsewhere on the site, and the way that worked. */
export function readTryAnswer({ today, with_wira: { deposit, twin } }: Pick<TryAnswer, "today" | "with_wira">): { today: Verdict; withWira: Verdict; way: TryWay } {
  const kept = today.muxed.named;
  const way = kept ? "token" : deposit.named && twin.named ? "both" : deposit.named ? "deposit" : twin.named ? "twin" : "none";
  return {
    today: kept ? "tags_id" : today.muxed.arrived ? "drops_id" : "rejects",
    withWira: way === "none" ? "rejects" : "tags_id",
    way,
  };
}
