import type { DiscoverConfig } from "./config.js";
import { consecutiveWindows, transfersIn, type LedgerRange } from "./discover.js";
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

type CustomTokens = Pick<Atlas, "sample" | "tokens">;

/** One transfer of a custom token, and whether the payer gave it an id. */
export interface CustomTransfer {
  contract: string;
  from: string;
  to: string;
  tagged: boolean;
}

/**
 * Reads each transfer of the custom tokens over the ledgers of `range`.
 * A window that cannot be read is an error, because a count would be too low without saying so.
 */
export async function customTransfers(
  pool: RpcPool,
  config: Pick<DiscoverConfig, "pageEvents" | "windowLedgers">,
  { sample, tokens: records }: CustomTokens,
  range: LedgerRange,
): Promise<{ transfers: CustomTransfer[]; callsRead: number }> {
  const custom = new Set(sample.custom);
  // These take an M or a W address and leave no trace of the id, so their event proves nothing.
  const silent = new Set(records.filter(({ verdict }) => verdict.m === "drops_id" || verdict.m === "accepts_static").map(({ contract }) => contract));
  const calls = new Map<string, boolean>();
  const windows = await Promise.all(consecutiveWindows(range, config.windowLedgers).map(async (window) => {
    const found: CustomTransfer[] = [];
    for (const { contractId, topic, value, txHash } of await transfersIn(pool, config.pageEvents, 3, window)) {
      const contract = String(contractId);
      if (!custom.has(contract)) continue;
      let tagged = tagOf(toPlain(value)) !== null;
      if (!tagged && silent.has(contract)) {
        if (!calls.has(txHash)) calls.set(txHash, await readCall(pool, txHash));
        tagged = calls.get(txHash)!;
      }
      const [from, to] = [1, 2].map((at) => field(toPlain(topic[at]), "address"));
      if (typeof from !== "string" || typeof to !== "string") throw new Error(`A transfer in ${txHash} does not name its two addresses`);
      found.push({ contract, from, to, tagged });
    }
    return found;
  }));
  return { transfers: windows.flat(), callsRead: calls.size };
}

/** Counts the ids in the transfers of the custom tokens, over the ledgers in which the atlas counted them. */
export async function countCustomTags(
  pool: RpcPool,
  config: Pick<DiscoverConfig, "pageEvents" | "windowLedgers">,
  atlas: Pick<Atlas, "network" | "window"> & CustomTokens,
): Promise<CustomTags> {
  const { from_ledger, to_ledger } = atlas.window;
  const { transfers, callsRead } = await customTransfers(pool, config, atlas, { from: from_ledger, to: to_ledger });
  const tokens = atlas.sample.custom.map((contract) => ({ contract, transfers: 0, tagged: 0 }));
  const byContract = new Map(tokens.map((token) => [token.contract, token]));
  for (const { contract, tagged } of transfers) {
    const token = byContract.get(contract)!;
    token.transfers++;
    if (tagged) token.tagged++;
  }
  return {
    schema: 1, network: atlas.network, generated_at: new Date().toISOString(), from_ledger, to_ledger,
    transfers: transfers.length, tagged: transfers.filter(({ tagged }) => tagged).length, calls_read: callsRead, tokens,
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
