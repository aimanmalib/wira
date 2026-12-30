import type { DiscoverConfig } from "./config.js";
import { consecutiveWindows, transfersIn } from "./discover.js";
import { field, toPlain, type Json } from "./json.js";
import type { RpcPool } from "./rpc.js";
import { tagOf } from "./simulate.js";
import type { Atlas } from "./stats.js";

/** The file `atlas/custom-tags.json`: how many real transfers of the custom tokens carried an id. */
export interface CustomTags {
  schema: 1;
  network: string;
  generated_at: string;
  /** Included. */
  from_ledger: number;
  /** Not included. */
  to_ledger: number;
  transfers: number;
  /** Transfers with an id in the event, or in the signed call where the event cannot show it. */
  tagged: number;
  /** Signed transactions read, for the tokens that take a payment and do not name its id. */
  calls_read: number;
  tokens: { contract: string; transfers: number; tagged: number }[];
}

/**
 * Whether a signed transaction gives a contract call an M or a W address, by its envelope as XDR-JSON. The call includes
 * what the payer authorised below it. The source of the transaction is not looked at: that is who pays, not who is paid.
 */
export function callsWithId(envelope: Json): boolean {
  const bumped = field(field(field(envelope, "tx_fee_bump"), "tx"), "inner_tx");
  const operations = field(field(field(bumped ?? envelope, "tx"), "tx"), "operations");
  if (!Array.isArray(operations)) throw new Error("The transaction has no operations");
  return operations.some((operation) => holdsMuxed(field(operation, "body")));
}

function holdsMuxed(value: Json | undefined): boolean {
  if (typeof value === "string") return /^[MW][A-Z2-7]{68}$/.test(value);
  return typeof value === "object" && value !== null && Object.values(value).some(holdsMuxed);
}

/**
 * Reads each transfer of the custom tokens again, over the ledgers in which the atlas counted them.
 * A window that cannot be read is an error, because the count would be too low without saying so.
 */
export async function countCustomTags(
  pool: RpcPool,
  config: Pick<DiscoverConfig, "pageEvents" | "windowLedgers">,
  { network, window, sample, tokens: records }: Pick<Atlas, "network" | "window" | "sample" | "tokens">,
): Promise<CustomTags> {
  const tokens = sample.custom.map((contract) => ({ contract, transfers: 0, tagged: 0 }));
  const byContract = new Map(tokens.map((token) => [token.contract, token]));
  // These take an M or a W address and leave no trace of the id, so their event proves nothing.
  const silent = new Set(records.filter(({ verdict }) => verdict.m === "drops_id" || verdict.m === "accepts_static").map(({ contract }) => contract));
  const calls = new Map<string, boolean>();
  const windows = consecutiveWindows({ from: window.from_ledger, to: window.to_ledger }, config.windowLedgers);
  await Promise.all(windows.map(async (range) => {
    for (const { contractId, value, txHash } of await transfersIn(pool, config.pageEvents, 3, range)) {
      const token = byContract.get(String(contractId));
      if (!token) continue;
      token.transfers++;
      if (tagOf(toPlain(value)) !== null) token.tagged++;
      else if (silent.has(token.contract)) {
        if (!calls.has(txHash)) calls.set(txHash, await readCall(pool, txHash));
        if (calls.get(txHash)) token.tagged++;
      }
    }
  }));
  const sum = (key: "transfers" | "tagged") => tokens.reduce((total, token) => total + token[key], 0);
  return {
    schema: 1, network, generated_at: new Date().toISOString(), from_ledger: window.from_ledger, to_ledger: window.to_ledger,
    transfers: sum("transfers"), tagged: sum("tagged"), calls_read: calls.size, tokens,
  };
}

async function readCall(pool: RpcPool, hash: string): Promise<boolean> {
  const envelope = await pool.call("getTransaction", async (server) => {
    const answer = await server.getTransaction(hash);
    if (!("envelopeXdr" in answer)) throw new Error(`transaction ${hash} is not kept`);
    return toPlain(answer.envelopeXdr);
  });
  return callsWithId(envelope);
}
