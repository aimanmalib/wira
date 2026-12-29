import type { WiraConfig } from "./config.js";
import { readContract } from "./contract.js";
import { recordFromEvidence, type RecordedPair, type SavedMeasurement, type TokenEvidence } from "./evidence.js";
import { Participants, type RecipientKind } from "./holders.js";
import type { RpcPool } from "./rpc.js";
import { encodeMuxed } from "./strkey.js";
import { readValue, simulateTransfer } from "./transfer.js";

export interface MeasureOptions {
  network: string;
  /** Address to simulate from. Without it, recent recipients of the token are tried. */
  holder?: string;
  /** Addresses to pay when the probe address cannot be paid. Without them, recent participants of the token are tried. */
  recipients?: string[];
}

/** What one payer could do: a pair for each kind of destination. */
interface Attempt {
  holder: string;
  pairs: Record<RecipientKind, RecordedPair>;
  ledger: number;
}

/** Measures one token: published interface, then simulated transfers to W and M. */
export async function measureToken(
  pool: RpcPool,
  config: WiraConfig,
  contract: string,
  { network, holder, recipients }: MeasureOptions,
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
  const participants = new Participants(pool, contract, config.holders, Object.values(probe));
  const [[symbol, name, decimals], found] = await Promise.all([labels, simulate()]);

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

  /**
   * Pays the probe addresses from one payer after another until both controls work. When no payer gets there, a
   * recent participant of the token takes the place of a probe that could not be paid.
   */
  async function simulate() {
    const payers = holder ? [holder] : await participants.payers();
    const attempts: Attempt[] = [];
    for (const payer of payers) {
      const attempt = await payProbes(payer);
      attempts.push(attempt);
      if (failing(attempt).length === 0) break;
    }
    const best = await payParticipants(attempts);
    const tried = attempts.length;
    if (best) return { holder: best.holder, contract_dest: best.pairs.C, account_dest: best.pairs.G, ledger: best.ledger, tried };
    const { sequence } = await pool.call("getLatestLedger", (server) => server.getLatestLedger());
    return { holder: null, contract_dest: null, account_dest: null, ledger: sequence, tried };
  }

  async function payProbes(from: string): Promise<Attempt> {
    const [w, m] = await Promise.all([simulatePair(from, probe.contract), simulatePair(from, probe.account)]);
    return { holder: from, pairs: { C: w.pair, G: m.pair }, ledger: Math.max(w.ledger, m.ledger) };
  }

  /** The attempt that got furthest. A failed control to a participant is dropped, so the one to the probe stays on record. */
  async function payParticipants(attempts: Attempt[]): Promise<Attempt | undefined> {
    const ranked = attempts.toSorted((a, b) => failing(a).length - failing(b).length);
    let best = ranked[0];
    if (!best || failing(best).length === 0) return best;
    const kinds = [...new Set(ranked.flatMap(failing))];
    const others = recipients ?? (await participants.recipients(ranked.map((attempt) => attempt.holder), kinds));
    for (const attempt of ranked) {
      const improved = { ...attempt, pairs: { ...attempt.pairs } };
      await Promise.all(
        failing(attempt).map(async (kind) => {
          for (const to of others.filter((address) => address.startsWith(kind) && address !== attempt.holder)) {
            const { pair, ledger } = await simulatePair(attempt.holder, to);
            if (!works(pair)) continue;
            improved.pairs[kind] = pair;
            improved.ledger = Math.max(improved.ledger, ledger);
            return;
          }
        }),
      );
      if (failing(improved).length < failing(best).length) best = improved;
      if (failing(best).length === 0) break;
    }
    return best;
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

/** Only a control that worked gives the muxed payment beside it a meaning. */
function works({ control }: RecordedPair): boolean {
  return control.response.error === undefined;
}

/** The kinds of destination that this payer could not pay, even without an id. */
function failing({ pairs }: Attempt): RecipientKind[] {
  return (["C", "G"] as const).filter((kind) => !works(pairs[kind]));
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
