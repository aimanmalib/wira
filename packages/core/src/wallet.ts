import type { Verdict } from "./classify.js";
import { ConfigError } from "./config.js";
import type { SavedMeasurement } from "./evidence.js";
import { field } from "./json.js";
import type { Atlas } from "./stats.js";

/** What was read in the source of a wallet: `wallet` in `wira.config.json`. */
export interface WalletConfig {
  name: string;
  formerly: string;
  version: string;
  released: string;
  /** The wallet offers an id when the `transfer` of a custom token has a parameter with this name. */
  parameter: string;
  /** The release file that `npm run demo:wallet` installs. */
  build: { url: string; sha256: string };
  sources: Record<"release" | "contractRule" | "nameRule" | "plainRule" | "change" | "serverRule" | "example" | "standard", string>;
}

/** One custom token: what the rule of the wallet says, next to what the token was measured to do. */
export interface WalletRow {
  contract: string;
  symbol: string | null;
  /** Names of the parameters of `transfer`, as the contract publishes them. */
  parameters: string[];
  offered: boolean;
  m: Verdict;
  w: Verdict;
  /** Null when the measurement cannot tell what the token does with the id. */
  agrees: boolean | null;
}

export interface WalletComparison {
  rows: WalletRow[];
  tokens: number;
  offered: number;
  offeredAndDropped: number;
  notOffered: number;
  notOfferedButNamed: number;
  /** The rule and the measurement say different things. */
  differ: number;
  /** W address: the token took the payment in a simulation, and of those, the event had the id. */
  acceptsW: number;
  namesW: number;
}

const UNCERTAIN: Verdict[] = ["accepts_static", "not_sep41", "unknown"];

export function readWalletConfig(json: unknown): WalletConfig {
  const { wallet } = (json ?? {}) as { wallet?: WalletConfig };
  for (const key of ["name", "formerly", "version", "released", "parameter"] as const) {
    if (!wallet?.[key]) throw new ConfigError(`wallet.${key} is missing`);
  }
  for (const key of ["release", "contractRule", "nameRule", "plainRule", "change", "serverRule", "example", "standard"] as const) {
    if (!URL.canParse(wallet!.sources?.[key])) throw new ConfigError(`wallet.sources.${key} needs a URL`);
  }
  if (!URL.canParse(wallet!.build?.url) || !/^[0-9a-f]{64}$/.test(wallet!.build.sha256)) {
    throw new ConfigError("wallet.build needs the URL of a release file and its SHA-256");
  }
  return wallet!;
}

/** Reads the atlas and its evidence only. An id is what a memo or an M address gives to a custom token. */
export function compareWallet(atlas: Atlas, measurements: SavedMeasurement[], parameter: string): WalletComparison {
  const evidence = new Map(measurements.map((saved) => [saved.evidence.contract, saved.evidence]));
  const rows = atlas.sample.custom.map((contract): WalletRow => {
    const token = atlas.tokens.find((row) => row.contract === contract);
    const inputs = field(evidence.get(contract)?.transfer_spec, "inputs");
    if (!token || !Array.isArray(inputs)) throw new Error(`${contract} has no saved transfer spec`);
    const parameters = inputs.map((input) => String(field(input, "name")));
    const { symbol, verdict: { m, w } } = token;
    const offered = parameters.includes(parameter);
    const agrees = UNCERTAIN.includes(m) ? null : offered === (m === "tags_id");
    return { contract, symbol, parameters, offered, m, w, agrees };
  });
  const count = (matches: (row: WalletRow) => boolean) => rows.filter(matches).length;
  return {
    rows,
    tokens: rows.length,
    offered: count(({ offered }) => offered),
    offeredAndDropped: count(({ offered, m }) => offered && m === "drops_id"),
    notOffered: count(({ offered }) => !offered),
    notOfferedButNamed: count(({ offered, m }) => !offered && m === "tags_id"),
    differ: count(({ agrees }) => agrees === false),
    acceptsW: count(({ w }) => w === "tags_id" || w === "drops_id"),
    namesW: count(({ w }) => w === "tags_id"),
  };
}
