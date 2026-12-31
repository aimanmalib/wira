/** Texts and figures made from `atlas/exchanges.json`, so that none of them is typed by hand. */
import { namedShare, totalPaid, type CustomTags, type ExchangePayments, type PaidAddress } from "@wira/core";

export const EXCHANGES_FILE = "atlas/exchanges.json";
const count = (n: number) => n.toLocaleString("en-US");
const day = (time: string) => time.slice(0, 10);

/** The need: exchanges take deposits at shared addresses and tell customers apart by the memo or the id. */
export function exchangesHeadline({ ledger, ledger_closed_at, active_days, addresses }: ExchangePayments): string {
  const total = totalPaid(addresses);
  return `On ${day(ledger_closed_at)}, before ledger ${ledger}, ${count(addresses.length)} exchange addresses that ask for a memo had been paid in the last ${active_days} days. ` +
    `${count(total.memo + total.muxed)} of the ${count(total.received)} latest payments into them (${namedShare(total)}%) carried a memo or a muxed id.`;
}

/** One exchange that says in public that its customers share one address. */
export function sharedHeadline({ shared }: ExchangePayments): string {
  return `${shared.name} [says](${shared.source}) that all its accounts use a single Stellar address, and that it takes muxed addresses. ` +
    `${count(shared.memo + shared.muxed)} of the ${count(shared.received)} latest payments into that address (${namedShare(shared)}%) carried a memo or a muxed id.`;
}

/** The gap: the custom tokens, over the ledgers of the atlas. */
export function customContrast({ transfers, tagged }: Pick<CustomTags, "transfers" | "tagged">, tokens: number): string {
  return `Of the ${count(transfers)} transfers of the ${tokens} custom tokens in the atlas, ${tagged === 0 ? "none" : count(tagged)} carried one.`;
}

/** Ledgers read for `noneReceived`: as many as the atlas covers. */
const READ_LEDGERS = 100_000;

/** Stands next to the share, so that nobody takes it for deposits in custom tokens. Read on 2026-12-31, see ADR 0036. */
export function noneReceived({ ledger }: ExchangePayments, tokens: number): string {
  return `In the ${count(READ_LEDGERS)} ledgers before ledger ${ledger}, none of these addresses received one of the ${tokens} tokens.`;
}

export function exchangesTable({ addresses }: ExchangePayments): string {
  const names = [...new Set(addresses.map(({ name }) => name))].sort((a, b) => a.localeCompare(b, "en"));
  const rows = names.map((name) => {
    const own = addresses.filter((address) => address.name === name);
    return row(name, own.length, totalPaid(own));
  });
  return `| Name in the directory | Addresses | Payments read | Memo | Muxed id | Neither |
|---|---|---|---|---|---|
${[...rows, row("**All**", addresses.length, totalPaid(addresses))].join("\n")}`;
}

function row(name: string, addresses: number, { received, memo, muxed, neither }: Pick<PaidAddress, "received" | "memo" | "muxed" | "neither">): string {
  return `| ${[name, addresses, received, memo, muxed, neither].map((cell) => (typeof cell === "number" ? count(cell) : cell)).join(" | ")} |`;
}

/** The part of `docs/demand.md` about exchanges. */
export function exchangesReport(exchanges: ExchangePayments, tags: CustomTags, tokens: number): string {
  return `## How exchanges know whose money arrived

${exchangesHeadline(exchanges)} ${sharedHeadline(exchanges)}

${noneReceived(exchanges, tokens)}

${customContrast(tags, tokens)} A custom token moves by contract call, and a contract call has
no memo, so the id has to be in the address.

- **Which addresses.** Those that the [public directory](https://github.com/stellar-expert/public-directory) of StellarExpert
  tags \`${exchanges.tags.join("` and `")}\`: ${count(exchanges.listed)}, of which ${count(exchanges.addresses.length)} were paid in the ${exchanges.active_days} days before ledger ${exchanges.ledger}. A
  label in the directory is not a statement by the exchange.
- **Which payments.** Classic payments that arrived, among the latest of each address on Horizon. Contract calls are not counted.
- **What it does not say.** These addresses ask for a memo, so a high share is expected. It shows how their owners tell
  customers apart. No exchange took part, and none has asked for this project.

<details>
<summary>Each name</summary>

${exchangesTable(exchanges)}

</details>

\`npm run demand:exchanges\` counts again now. \`npm run demand:exchanges -- --check\` repeats the saved count at its own ledger.`;
}

/** Every pair, percentage and ledger that a text about these payments may state. */
export function exchangesFacts({ addresses, shared, ledger }: ExchangePayments) {
  const groups = [totalPaid(addresses), shared];
  return {
    pairs: groups.flatMap(({ received, memo, muxed, neither }) => [memo + muxed, memo, muxed, neither].map((n) => `${n} of ${received}`)),
    shares: groups.map(namedShare),
    ledgers: [ledger],
  };
}
