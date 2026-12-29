import type { TokenLabel, TokenRecord } from "./atlas.js";
import type { WiraConfig } from "./config.js";
import { consecutiveWindows, countTransfers, spacedWindows, type TransferCount } from "./discover.js";
import type { SavedMeasurement } from "./evidence.js";
import { measureToken } from "./measure.js";
import { ContractNotFoundError, type RpcPool } from "./rpc.js";
import { ATLAS_SCHEMA, computeTotals, type Atlas, type AtlasSample } from "./stats.js";

export interface ScanInput {
  network: string;
  /** Contracts to measure in addition to the ones found. */
  added: string[];
  labels: Record<string, TokenLabel>;
  onProgress?: (line: string) => void;
}

export interface ScanResult {
  atlas: Atlas;
  /** What each record of the atlas was derived from. */
  measurements: SavedMeasurement[];
}

/** Counts recent transfers, measures the tokens that moved and builds the atlas. */
export async function scanNetwork(pool: RpcPool, config: WiraConfig, input: ScanInput): Promise<ScanResult> {
  const { network, added, labels, onProgress = () => {} } = input;
  const net = config.networks[network];
  if (!net) throw new Error(`Unknown network "${network}"`);
  const { discover } = config;

  const { sequence } = await pool.call("getLatestLedger", (server) => server.getLatestLedger());
  const range = { from: sequence - discover.ledgers, to: sequence };
  onProgress(`Counting transfers in ledgers ${range.from} to ${range.to}`);
  const custom = await countTransfers(pool, discover, 3, consecutiveWindows(range, discover.windowLedgers));
  const sac = await countTransfers(pool, discover, 4, spacedWindows(range, discover.sacWindows, discover.sacWindowLedgers));
  onProgress(`${custom.transfers} transfers of ${custom.contracts.length} custom contracts, ${custom.windows_failed} windows failed`);

  const sample: AtlasSample = { custom: [], sac: [], added: [], not_tokens: [], not_deployed: [] };
  const measurements: SavedMeasurement[] = [];
  const tokens: TokenRecord[] = [];
  const measure = async (contract: string) => {
    const measurement = await measureToken(pool, config, contract, { network });
    const { symbol, verdict } = measurement.record;
    onProgress(`${contract}  ${symbol ?? "?"}  W ${verdict.w}, M ${verdict.m}`);
    return measurement;
  };
  const keep = (measurement: SavedMeasurement, count: TransferCount | null) => {
    const { contract } = measurement.evidence;
    const transfers = count?.contracts.find((entry) => entry.contract === contract)?.transfers ?? 0;
    measurements.push(measurement);
    tokens.push({
      ...measurement.record,
      label: labels[contract] ?? null,
      activity: count && { transfers, window_ledgers: count.ledgers },
    });
  };

  for (const { contract, transfers } of custom.contracts) {
    if (sample.custom.length === discover.custom) break;
    const measurement = await measure(contract);
    if (measurement.record.verdict.w === "not_sep41" || measurement.record.kind === "sac") {
      sample.not_tokens.push({ contract, transfers, transfer_params: measurement.record.static?.transfer_params ?? null });
      continue;
    }
    sample.custom.push(contract);
    keep(measurement, custom);
  }
  for (const { contract } of sac.contracts) {
    if (sample.sac.length === discover.sac) break;
    let measurement: SavedMeasurement;
    try {
      measurement = await measure(contract);
    } catch (error) {
      if (!(error instanceof ContractNotFoundError)) throw error;
      onProgress(`${contract}  not deployed`);
      sample.not_deployed.push(contract);
      continue;
    }
    // A custom token can emit a fourth topic too.
    if (measurement.record.kind !== "sac") continue;
    sample.sac.push(contract);
    keep(measurement, sac);
  }
  for (const contract of added) {
    if (tokens.some((token) => token.contract === contract)) continue;
    const measurement = await measure(contract);
    sample.added.push(contract);
    keep(measurement, measurement.record.kind === "sac" ? null : custom);
  }

  const window = {
    from_ledger: range.from,
    to_ledger: range.to,
    windows_ok: custom.windows_ok,
    windows_failed: custom.windows_failed,
    custom_contracts: custom.contracts.length,
    custom_transfers: custom.transfers,
    small_below: discover.smallBelow,
  };
  const atlas: Atlas = {
    schema: ATLAS_SCHEMA,
    network,
    generated_at: new Date().toISOString(),
    ledger: Math.max(...tokens.map(({ ledger }) => ledger)),
    rpc_hosts: pool.hosts,
    window,
    probe: { ...net.probe, id: config.probe.id },
    sample,
    totals: computeTotals(tokens, sample, window),
    tokens,
  };
  return { atlas, measurements };
}
