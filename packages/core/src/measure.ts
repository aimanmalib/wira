import type { WiraConfig } from "./config.js";
import { readContract } from "./contract.js";
import { recordFromEvidence, type RecordedPair, type SavedMeasurement, type TokenEvidence } from "./evidence.js";
import { findHolders } from "./holders.js";
import type { RpcPool } from "./rpc.js";
import { encodeMuxed } from "./strkey.js";
import { readValue, simulateTransfer } from "./transfer.js";

export interface MeasureOptions {
  network: string;
  /** Address to simulate from. Without it, recent recipients of the token are tried. */
  holder?: string;
}

type Simulated = Pick<TokenEvidence, "contract_dest" | "account_dest" | "ledger">;

/** Measures one token: published interface, then simulated transfers to W and M. */
export async function measureToken(
  pool: RpcPool,
  config: WiraConfig,
  contract: string,
  { network, holder }: MeasureOptions,
): Promise<SavedMeasurement> {
  const net = config.networks[network];
  if (!net) throw new Error(`Unknown network "${network}"`);
  const published = await readContract(pool, contract);
  const { probe, passphrase } = net;

  const labels = Promise.all(
    ["symbol", "name", "decimals"].map((method) =>
      pool.call("simulateTransaction", (server) => readValue(server, passphrase, contract, method)),
    ),
  );
  const search = async () => {
    const candidates = holder ? [holder] : await findHolders(pool, contract, config.holders, Object.values(probe));
    return simulateFrom(candidates);
  };
  const [[symbol, name, decimals], found] = await Promise.all([labels, search()]);

  const evidence: TokenEvidence = {
    network,
    contract,
    ledger: found.ledger,
    probe: { ...probe, id: config.probe.id },
    ...published,
    symbol: text(symbol),
    name: text(name),
    decimals: typeof decimals === "number" ? decimals : null,
    holder: found.holder,
    holders_tried: found.tried,
    contract_dest: found.contract_dest,
    account_dest: found.account_dest,
  };
  return { evidence, record: recordFromEvidence(evidence) };

  /** Stops at the first candidate that can pay both probes; otherwise keeps the one that got furthest. */
  async function simulateFrom(candidates: string[]) {
    let best: (Simulated & { holder: string }) | null = null;
    let tried = 0;
    for (const candidate of candidates) {
      const result = await simulateBoth(candidate);
      tried++;
      if (best === null || working(result) > working(best)) best = { ...result, holder: candidate };
      if (working(best) === 2) break;
    }
    if (best) return { ...best, tried };
    const { sequence } = await pool.call("getLatestLedger", (server) => server.getLatestLedger());
    return { holder: null, contract_dest: null, account_dest: null, ledger: sequence, tried };
  }

  async function simulateBoth(from: string): Promise<Simulated> {
    const [w, m] = await Promise.all([simulatePair(from, probe.contract), simulatePair(from, probe.account)]);
    return { contract_dest: w.pair, account_dest: m.pair, ledger: Math.max(w.ledger, m.ledger) };
  }

  /** Both simulations go to one endpoint, back to back, so that only the destination differs. */
  function simulatePair(from: string, base: string): Promise<{ pair: RecordedPair; ledger: number }> {
    return pool.call("simulateTransaction", async (server) => {
      const control = await simulateTransfer(server, passphrase, contract, from, base);
      const muxed = await simulateTransfer(server, passphrase, contract, from, encodeMuxed(base, config.probe.id));
      return { pair: { control: control.transfer, muxed: muxed.transfer }, ledger: muxed.ledger };
    });
  }
}

/** How many of the two control transfers succeeded. */
function working({ contract_dest, account_dest }: Simulated): number {
  return [contract_dest, account_dest].filter((pair) => pair && pair.control.response.error === undefined).length;
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
