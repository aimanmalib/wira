import type { WiraConfig } from "./config.js";
import type { RpcPool } from "./rpc.js";
import type { Atlas } from "./stats.js";
import { readAt } from "./transfer.js";

/** What one custom token says about its own supply. */
export interface TokenSupply {
  contract: string;
  symbol: string | null;
  /** The ledger of these answers, which is later than the one of the atlas. */
  ledger: number;
  /** The function that answered; null when the token has none of the known ones, or it gave no amount. */
  function: string | null;
  /** In the smallest unit, as text because it can be larger than a safe number. Null when not reported. */
  supply: string | null;
  decimals: number | null;
}

/** The file `atlas/supply.json`, written by `npm run supply`. */
export interface Supply {
  schema: 1;
  network: string;
  generated_at: string;
  /** Lowest and highest ledger of the readings. */
  from_ledger: number;
  to_ledger: number;
  tokens: TokenSupply[];
}

/** An i128 has at most 39 digits, so more decimals than this describe no amount. */
const MOST_DECIMALS = 38;

/**
 * Asks each custom token of the atlas for its supply and decimals, by simulation. A simulation answers for the latest ledger
 * only, so each reading keeps its own. A token that no endpoint could be asked about is an error, not "not reported".
 */
export async function readSupply(pool: RpcPool, { networks, supply: { functions } }: Pick<WiraConfig, "networks" | "supply">, atlas: Atlas): Promise<Supply> {
  const { passphrase } = networks[atlas.network]!;
  const tokens = await Promise.all(
    atlas.sample.custom.map((contract) =>
      // All answers for one token come from one endpoint.
      pool.call("simulateTransaction", async (server): Promise<TokenSupply> => {
        const symbol = atlas.tokens.find((token) => token.contract === contract)?.symbol ?? null;
        const decimals = await readAt(server, passphrase, contract, "decimals");
        const token = { contract, symbol, decimals: typeof decimals.value === "number" ? decimals.value : null };
        let { ledger } = decimals;
        for (const name of functions) {
          const answer = await readAt(server, passphrase, contract, name);
          ledger = answer.ledger;
          if (typeof answer.value === "bigint" && answer.value >= 0n) {
            return { ...token, ledger, function: name, supply: answer.value.toString() };
          }
        }
        return { ...token, ledger, function: null, supply: null };
      }),
    ),
  );
  const ledgers = tokens.map(({ ledger }) => ledger);
  return {
    schema: 1,
    network: atlas.network,
    generated_at: new Date().toISOString(),
    from_ledger: Math.min(...ledgers),
    to_ledger: Math.max(...ledgers),
    tokens,
  };
}

/**
 * The supply in whole tokens, such as "1,952,053,907.74": two decimals, cut and not rounded. A smaller amount than 0.01 keeps
 * all of its digits, so that it does not read as nothing. Null when the token does not report enough to say it.
 */
export function supplyText({ supply, decimals }: Pick<TokenSupply, "supply" | "decimals">): string | null {
  if (supply === null || decimals === null || decimals > MOST_DECIMALS) return null;
  const digits = supply.padStart(decimals + 1, "0");
  const whole = BigInt(digits.slice(0, digits.length - decimals)).toLocaleString("en-US");
  const fraction = digits.slice(digits.length - decimals);
  const shown = whole === "0" && /^00.*[1-9]/.test(fraction) ? fraction : fraction.slice(0, 2);
  const kept = shown.replace(/0+$/, "");
  return kept === "" ? whole : `${whole}.${kept.padEnd(2, "0")}`;
}

/** What in the saved supplies does not fit the atlas; empty when everything does. */
export function auditSupply(supply: Supply, atlas: Atlas): string[] {
  const problems: string[] = [];
  const { from_ledger, to_ledger, tokens } = supply;
  if (supply.network !== atlas.network) problems.push(`network ${supply.network}, atlas ${atlas.network}`);
  if (!(from_ledger >= atlas.ledger)) problems.push(`ledger ${from_ledger} is before the atlas`);
  const listed = tokens.map(({ contract }) => contract);
  if (new Set(listed).size !== listed.length) problems.push("a token is listed twice");
  for (const contract of atlas.sample.custom) if (!listed.includes(contract)) problems.push(`${contract} was not read`);
  for (const token of tokens) {
    const { contract, symbol, decimals, ledger } = token;
    const record = atlas.tokens.find((row) => row.contract === contract);
    if (!record || !atlas.sample.custom.includes(contract)) {
      problems.push(`${contract} is not a custom token of the atlas`);
      continue;
    }
    if (symbol !== record.symbol) problems.push(`${contract}: symbol ${symbol}, atlas ${record.symbol}`);
    if (decimals !== record.decimals) problems.push(`${contract}: ${decimals} decimals, atlas ${record.decimals}`);
    if (ledger < from_ledger || ledger > to_ledger) problems.push(`${contract}: ledger ${ledger} is outside the readings`);
    if ((token.supply === null) !== (token.function === null)) problems.push(`${contract}: a supply needs the function that gave it`);
    if (token.supply !== null && !/^(?:0|[1-9]\d*)$/.test(token.supply)) problems.push(`${contract}: supply ${token.supply} is not an amount`);
  }
  return problems;
}

/** Tokens that the public directory names come first. Otherwise the order stays, which in the atlas is by transfers. */
export function labelledFirst<T extends { label: unknown }>(tokens: T[]): T[] {
  return tokens.toSorted((a, b) => Number(b.label !== null) - Number(a.label !== null));
}
