import {
  SAC_LABEL,
  VERDICT_LABELS,
  muxedIdOf,
  type Basis,
  type SimulationOutcome,
  type SimulationPair,
  type TokenRecord,
  type Verdict,
} from "@wira/core";

/** Plain text report of one measurement: both verdicts, then the evidence behind them. */
export function describe(record: TokenRecord): string {
  const { verdict, basis, dynamic } = record;
  const title = [record.symbol, record.name !== record.symbol && record.name && `(${record.name})`].filter(Boolean).join(" ");
  const lines = [
    printable(title || "Unnamed token"),
    `contract   ${record.contract}`,
    `ledger     ${record.ledger}`,
    "",
    `W address  ${label(verdict.w, basis.w)}`,
    `M address  ${label(verdict.m, basis.m)}`,
    "",
    `spec       ${specLine(record)}`,
    `holder     ${dynamic.holder ?? "none found"}`,
    ...pairLines("C", "W", dynamic.contract_dest),
    ...pairLines("G", "M", dynamic.account_dest),
    ...record.notes.map((note) => `note       ${printable(note)}`),
    "",
    `Reproduce: ${record.reproduce}`,
  ];
  return lines.join("\n");
}

export function label(verdict: Verdict, basis: Basis): string {
  if (basis === "sac") return SAC_LABEL;
  const text = VERDICT_LABELS[verdict];
  return text.includes(basis) ? text : `${text} [${basis}]`;
}

function specLine(record: TokenRecord): string {
  if (record.static === null) return "none: Stellar Asset Contract";
  const { transfer_params, to_type } = record.static;
  return to_type === null ? "no transfer with a destination" : `transfer(${transfer_params.join(", ")})`;
}

function pairLines(plain: string, muxed: string, pair: SimulationPair | null): string[] {
  if (pair === null) return [];
  return [`pay to ${plain}   ${outcome(pair.control, false)}`, `pay to ${muxed}   ${outcome(pair.muxed, true)}`];
}

function outcome({ ok, error, event_data }: SimulationOutcome, muxed: boolean): string {
  if (!ok) return printable(`fails: ${error}`);
  if (!muxed) return "succeeds";
  const id = muxedIdOf(event_data);
  return id === null ? "succeeds, no id in the transfer event" : printable(`succeeds, transfer event carries id ${id}`);
}

/** Names and errors come from the contract. Control characters could rewrite the terminal. */
export function printable(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "\uFFFD");
}
