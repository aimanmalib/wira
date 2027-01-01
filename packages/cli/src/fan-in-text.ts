/** Texts and figures made from `atlas/fan-in.json`, so that none of them is typed by hand. */
import { firstAccount, type Atlas, type ExchangePayments, type FanIn } from "@wira/core";

export const FAN_IN_FILE = "atlas/fan-in.json";
const count = (n: number) => n.toLocaleString("en-US");
const covered = ({ from_ledger, to_ledger }: FanIn) => count(to_ledger - from_ledger);

/** Stands wherever the share of payments into exchanges does, so that nobody takes it for deposits in custom tokens. */
export function noneReceived(fanIn: FanIn): string {
  const { received } = fanIn.exchanges;
  return `In ${covered(fanIn)} ledgers ${received === 0 ? "none" : count(received)} of the exchange addresses I read received one of the ${fanIn.tokens} tokens.`;
}

/** What does happen: many payers, one account, no customer id. */
export function fanInHeadline(fanIn: FanIn): string {
  const { to_ledger, tokens, min_payers } = fanIn;
  const period = `In the ${covered(fanIn)} ledgers before ledger ${to_ledger},`;
  const account = firstAccount(fanIn);
  if (!account) return `${period} no account received the ${tokens} tokens from ${min_payers} or more different payers.`;
  return `${period} ${count(account.payers)} different payers sent custom tokens to one account, in ${count(account.transfers)} payments. ` +
    `${account.tagged === 0 ? "None" : count(account.tagged)} of those payments carried a customer id.`;
}

/** Who the payers belong to, for the README. Nothing when the directory has no name for the account that opened it. */
export function openedSentence({ opened }: Pick<FanIn, "opened">): string | undefined {
  if (!opened?.label) return undefined;
  const { label, sample } = opened;
  return `The account that opened it is labelled ${label} on StellarExpert, and the same account opened ${sampled(sample)} payers I looked at. ` +
    `${everyOne(sample) ? `So ${label} can tell them apart by account. ` : ""}${ONE_ADDRESS}`;
}

type Sample = NonNullable<FanIn["opened"]>["sample"];
const ONE_ADDRESS = "A business with one approved address sees only the sender.";
const everyOne = ({ same, payers }: Sample) => payers.length > 0 && same === payers.length;
const sampled = (sample: Sample) => `${everyOne(sample) ? "each" : count(sample.same)} of the ${count(sample.payers.length)}`;

/** The same for `docs/demand.md`, with what stays unknown. */
function ownerReport(fanIn: FanIn): string {
  const { opened } = fanIn;
  const more = "[limits.md](limits.md#the-count-of-payers-that-share-an-address)";
  if (!opened?.label) return `- **What it does not say.** Who owns the account, why it was paid, or that a payment was lost. Its owner can know the payers in
  another way, such as a list of approved addresses. More in ${more}.`;
  const { label, labels, sample } = opened;
  const first = labels.find(({ address }) => address === fanIn.addresses[0]?.address)?.label;
  return `- **Whose account it is.** The account with ${count(firstAccount(fanIn)!.payers)} payers was opened by an account that StellarExpert labels ${label}${first ? `, and the
  first address in the table is labelled ${first}` : ""}. The same account opened ${sampled(sample)} payers I looked
  at${everyOne(sample) ? `, so ${label} can tell its payers apart by account` : ""}. ${ONE_ADDRESS}
- **What it does not say.** Why the account was paid, or that a payment was lost. The ${count(sample.payers.length)} payers are a sample.
  More in ${more}.`;
}

/** Holds in `docs/limits.md`. */
export function openedLimits(fanIn: FanIn): string | undefined {
  const { opened } = fanIn;
  if (!opened?.label) return undefined;
  const { label, sample } = opened;
  return `StellarExpert labels the account that opened the account with the most payers ${label}. ` +
    `I looked at ${count(sample.payers.length)} of its ${count(firstAccount(fanIn)!.payers)} payers, picked with a fixed seed, and the same account opened ${everyOne(sample) ? "each" : count(sample.same)} of them.`;
}

export function fanInTable({ addresses }: FanIn, atlas: Pick<Atlas, "tokens">): string {
  const symbol = (contract: string) => atlas.tokens.find((token) => token.contract === contract)?.symbol ?? contract;
  const rows = addresses.map(({ address, payers, transfers, tagged, tokens }) =>
    `| \`${address}\` | ${count(payers)} | ${count(transfers)} | ${count(tagged)} | ${tokens.map(({ contract, transfers: n }) => `${symbol(contract)} ${count(n)}`).join(", ")} |`);
  return ["| Address | Different payers | Transfers | With an id | Tokens |", "|---|---|---|---|---|", ...rows].join("\n");
}

/** The part of `docs/demand.md` about payers that share an address. */
export function fanInReport(fanIn: FanIn, atlas: Pick<Atlas, "tokens">): string {
  return `## How many payers share one address in the custom tokens

${fanInHeadline(fanIn)}

${fanInTable(fanIn, atlas)}

- **Which transfers.** Each \`transfer\` event of the ${fanIn.tokens} custom tokens in the atlas, from ledger ${fanIn.from_ledger} up to ledger ${fanIn.to_ledger}: ${count(fanIn.transfers)}
  transfers to ${count(fanIn.recipients)} addresses. A payer is the address that the tokens left. The table lists each address with ${fanIn.min_payers} or
  more payers.
- **Accounts and contracts.** An address that starts with C is a contract, such as a pool. When a payer calls it, it knows
  who paid. An account, which starts with G, only sees what the payment says.
- **How an id was looked for.** In the event. A token that drops the id does not show it there, so for those the ${count(fanIn.calls_read)}
  signed transactions were read too.
${ownerReport(fanIn)}

\`npm run demand:fan-in\` counts again now. \`npm run demand:fan-in -- --check\` repeats the saved count at its own ledgers, while the
endpoints keep them (about seven days).`;
}

/** Why the count does not belong to the saved atlas and exchange addresses. */
export function fanInProblems({ tokens, exchanges }: FanIn, atlas: Pick<Atlas, "totals">, { ledger, addresses }: ExchangePayments): string[] {
  const problems: string[] = [];
  if (tokens !== atlas.totals.custom_tokens) problems.push(`it covers ${tokens} tokens, and the atlas ${atlas.totals.custom_tokens}`);
  if (exchanges.ledger !== ledger || exchanges.addresses !== addresses.length) problems.push("it looked for other exchange addresses than those saved");
  return problems;
}

/** A statement about the sample: "each of the 40 payers I looked at", "all 40 accounts I looked at", "39 of the 40 payers I looked at". */
const SAMPLE = /\b(?:(each|\d+) of the|(all)) (\d+) (?:payers|accounts) I looked at\b/gi;

/** Statements about who opened the payers that the saved sample does not support. */
export function wrongOpened(text: string, { opened }: Pick<FanIn, "opened">): string[] {
  return [...text.replace(/[*\s]+/g, " ").matchAll(SAMPLE)]
    .filter(([, some, all, size]) => {
      const same = all || some!.toLowerCase() === "each" ? Number(size) : Number(some);
      return !opened?.label || opened.sample.payers.length !== Number(size) || opened.sample.same !== same;
    })
    .map(([claim]) => `"${claim}" is not what ${FAN_IN_FILE} has`);
}

const PAYERS = /\b(\d[\d,]*) different payers\b/gi;

/** Statements about payers that share an address and that the saved count does not support. */
export function wrongPayers(text: string, { addresses }: FanIn): string[] {
  const known = new Set(addresses.map(({ payers }) => payers));
  return [...text.replace(/\*+/g, "").replace(/\s+/g, " ").matchAll(PAYERS)]
    .filter(([, payers]) => !known.has(Number(payers!.replaceAll(",", ""))))
    .map(([claim]) => `"${claim}" is not a count in ${FAN_IN_FILE}`);
}
