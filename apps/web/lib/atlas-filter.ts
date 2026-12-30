import type { TokenRecord } from "@wira/core";
import { outcomeOf, OUTCOMES, type Outcome } from "./outcome";
import { displaySymbol } from "./token-name";

export type Result = Outcome | "other";
export type Order = "labelled" | "most" | "fewest" | "name";

export const ORDERS: Order[] = ["labelled", "most", "fewest", "name"];

/** What the controls of the atlas need to know about one row. */
export interface Entry {
  contract: string;
  name: string;
  /** The code, name and project, in lower case. A search looks anywhere in them. */
  text: string;
  transfers: number;
  /** The public directory has an entry for it. */
  labelled: boolean;
  /** One result, or two when W and M differ. */
  results: Result[];
}

export interface Choice {
  query: string;
  result: Result | "all";
  order: Order;
  /** Tokens with fewer transfers are left out. Zero leaves out none. */
  atLeast: number;
}

/**
 * The first rows, for a phone: the labelled tokens and the busiest ones, or as many from the start of another order.
 * A search or a filter has already made the list short, so then it is every row.
 */
export function firstRows<T extends Entry>(chosen: T[], { query, result, order, atLeast }: Choice, busiest: number): Set<string> {
  const contracts = (entries: T[]) => entries.map(({ contract }) => contract);
  if (query.trim() !== "" || result !== "all" || atLeast > 0) return new Set(contracts(chosen));
  const active = new Set(contracts([...chosen].sort(COMPARE.most).slice(0, busiest)));
  const leading = chosen.filter(({ contract, labelled }) => labelled || active.has(contract));
  return new Set(contracts(order === "labelled" ? leading : chosen.slice(0, leading.length)));
}

export const EVERYTHING: Choice = { query: "", result: "all", order: "labelled", atLeast: 0 };

export function entryOf({ contract, symbol, name, label, activity, verdict }: TokenRecord): Entry {
  const shown = displaySymbol(symbol);
  return {
    contract,
    name: shown,
    text: [shown, name, label?.project].filter(Boolean).join("\n").toLowerCase(),
    transfers: activity?.transfers ?? 0,
    labelled: label !== null,
    results: [...new Set([outcomeOf(verdict.w), outcomeOf(verdict.m)])],
  };
}

/** The entries to show, in order. Entries that compare as equal keep the order of the atlas. */
export function choose<T extends Entry>(entries: T[], { query, result, order, atLeast }: Choice): T[] {
  const wanted = query.trim().toLowerCase();
  return entries
    .filter((entry) => finds(entry, wanted) && entry.transfers >= atLeast && (result === "all" || entry.results.includes(result)))
    .sort(COMPARE[order]);
}

/** An address is searched from its start or its end, as people shorten it. The middle would match short words by chance. */
function finds({ text, contract }: Entry, wanted: string): boolean {
  const address = contract.toLowerCase();
  return text.includes(wanted) || address.startsWith(wanted) || address.endsWith(wanted);
}

const COMPARE: Record<Order, (a: Entry, b: Entry) => number> = {
  labelled: (a, b) => Number(b.labelled) - Number(a.labelled) || b.transfers - a.transfers,
  most: (a, b) => b.transfers - a.transfers,
  fewest: (a, b) => a.transfers - b.transfers,
  name: (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
};

/** The results that some row has, with the number of rows, so that no choice leads to an empty table by itself. */
export function resultCounts(entries: Entry[]): { result: Result; count: number }[] {
  const all: Result[] = [...OUTCOMES.map(([outcome]) => outcome), "other"];
  return all
    .map((result) => ({ result, count: entries.filter(({ results }) => results.includes(result)).length }))
    .filter(({ count }) => count > 0);
}
