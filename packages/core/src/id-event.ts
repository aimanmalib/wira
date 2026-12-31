import type { Api } from "@stellar/stellar-sdk/rpc";
import { field, toPlain } from "./json.js";
import { muxedIdOf } from "./simulate.js";

/** Id and amount in the first event called `event` that `contract` itself emitted, or null when there is none. */
export function idEvent(
  transaction: Pick<Api.GetSuccessfulTransactionResponse, "events">,
  contract: string,
  event: string,
): { id: string; amount: string } | null {
  for (const emitted of transaction.events.contractEventsXdr.flat()) {
    const plain = toPlain(emitted);
    const body = field(field(plain, "body"), "v0");
    const topics = field(body, "topics");
    const name = Array.isArray(topics) ? field(topics[0], "symbol") : undefined;
    if (field(plain, "contract_id") !== contract || name !== event) continue;
    const data = field(body, "data") ?? null;
    const id = muxedIdOf(data);
    const entries = field(data, "map");
    const entry = Array.isArray(entries) ? entries.find((e) => field(field(e, "key"), "symbol") === "amount") : undefined;
    const amount = field(field(entry, "val"), "i128");
    if (id !== null && typeof amount === "string") return { id, amount };
  }
  return null;
}
