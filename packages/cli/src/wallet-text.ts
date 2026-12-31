/** Texts and figures about the rule of a wallet and the measurements next to it, so that none of them is typed by hand. */
import { fromUnits, VERDICT_LABELS, type Atlas, type CustomTags, type WalletComparison, type WalletConfig, type WalletRow } from "@wira/core";
import { cell } from "./markdown.js";
import { WALLET_RUN, type WalletRun } from "./wallet-run.js";
import { placeSection } from "./worked-examples.js";

export const WALLET_GUIDE = "docs/wallets.md";
const HEADING = "### What a wallet does today";

const count = (n: number) => n.toLocaleString("en-US");
const tx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The section of the README, and the opening of `docs/wallets.md`. */
export function walletNote(compared: WalletComparison, wallet: WalletConfig, run: WalletRun): string {
  const { tokens, acceptsW, namesW, offered, offeredAndDropped, notOfferedButNamed } = compared;
  const { name, formerly, version, released, parameter, sources } = wallet;
  return `${name} (formerly ${formerly}) is the wallet built by the Stellar Development Foundation. On ${day(run.recorded_at)} I installed
version ${version} ([this build](${wallet.build.url}) from its GitHub releases) and used its send screen on testnet, for a customer with the number ${run.deposit.id}. The [sample
token](docs/onchain.md) refuses such a number, as some tokens on mainnet do.

- **The token, to an M address.** The wallet stops and says: "${run.refused.text}"
- **The token, to the customer's [deposit address](docs/onchain.md#the-deposit-address).** [The wallet paid it](${tx(run.deposit.tx)}). Another account then moved the money on, and [that event](${tx(run.deposit.sweep_tx)}) names the customer.
- **The token's twin.** This screen cannot pay it. The wallet takes the M address, and it turns a plain address with a memo into the same M address. Its server then [does not prepare a transfer that calls a second contract](${sources.serverRule}), which a twin has to do: "${run.muxed.answer}".
- **A token with the parameter \`${parameter}\`, to the same M address.** [The wallet paid it](${tx(run.fixed.tx)}), and the event names the customer. This is the sample token after [the change for token teams](docs/fix.md).
- **The twin, from a [payment link](https://wira.sasateguh.com/pay).** The page prepares that call and the wallet signs it. [The payment](${tx(run.page.tx)}) went through the twin, and its event names the customer.

I also read the source of [the release](${sources.release}), dated ${released}, next to the measurements in this repository:

- **W addresses.** The send screen [blocks a W address for each custom token](${sources.contractRule}). [The change that added this](${sources.change}) says "Only a SAC accepts \`W\`." In simulations, ${acceptsW} of the ${tokens} custom tokens accept one, and ${namesW} of the ${tokens} also keep the id.
- **M addresses and memos.** The wallet [looks for a parameter named \`${parameter}\`](${sources.nameRule}). ${offered} of the ${tokens} have one. ${offeredAndDropped} of the ${offered} leave the id out of the event, so the money arrives without a name. ${notOfferedButNamed} tokens without that name do keep the id.
- **Plain contract addresses.** The wallet [accepts them as a destination](${sources.plainRule}), and a Wira deposit address is one. The deposit addresses exist on testnet only.

A name in the interface cannot say what a contract does with the id. A simulation of the payment can.
\`npm run compare:wallet\` prints both for each token.`;
}

export function placeWalletNote(readme: string, note: string): string {
  return placeSection(readme, HEADING, `${note} Table: [${WALLET_GUIDE}](${WALLET_GUIDE}).`);
}

/** Real payments, so that a comparison of simulations is not read as a count of losses. */
export function customTagsSentence({ transfers, tagged, calls_read, tokens, from_ledger, to_ledger }: CustomTags): string {
  const carried = tagged === 0 ? "none" : count(tagged);
  return (
    `Of the ${count(transfers)} transfers of these ${tokens.length} tokens from ledger ${from_ledger} up to ledger ${to_ledger}, ${carried} carried an id. ` +
    `A token that drops the id does not show it in the event, so for those the ${count(calls_read)} signed transactions were read too.`
  );
}

const RULE = { true: "Offers an id", false: "Does not offer an id" } as const;

export function walletTable({ rows }: WalletComparison): string {
  return `| Token | Contract | Parameters of \`transfer\` | Wallet, by the name | Token, measured with an M address | Agree |
|---|---|---|---|---|---|
${rows.map(row).join("\n")}`;
}

function row({ symbol, contract, parameters, offered, m, agrees }: WalletRow): string {
  const cells = [
    cell(symbol ?? "?"),
    `\`${contract}\``,
    cell(parameters.join(", ")),
    RULE[`${offered}`],
    VERDICT_LABELS[m],
    agrees === null ? "not confirmed" : agrees ? "yes" : "no",
  ];
  return `| ${cells.join(" | ")} |`;
}

function summary({ rows }: WalletComparison): string {
  const verdicts = [...new Set(rows.map(({ m }) => m))].sort((a, b) => Object.keys(VERDICT_LABELS).indexOf(a) - Object.keys(VERDICT_LABELS).indexOf(b));
  const line = (offered: boolean) => {
    const those = rows.filter((entry) => entry.offered === offered);
    return `| ${[RULE[`${offered}`], those.length, ...verdicts.map((verdict) => those.filter(({ m }) => m === verdict).length)].join(" | ")} |`;
  };
  return `| Wallet, by the name | Tokens | ${verdicts.map((verdict) => VERDICT_LABELS[verdict]).join(" | ")} |
|${"---|".repeat(verdicts.length + 2)}
${line(true)}
${line(false)}`;
}

/** `docs/wallets.md` */
export function walletReport(atlas: Atlas, compared: WalletComparison, wallet: WalletConfig, tags: CustomTags, run: WalletRun): string {
  const { name, version, parameter, sources } = wallet;
  return `# Wallets

Generated by \`npm run compare:wallet -- --save\` from [\`atlas/mainnet.json\`](../atlas/mainnet.json) and
[\`atlas/evidence\`](../atlas/evidence), measured at ledger ${atlas.ledger}.

${walletNote(compared, wallet, run).replaceAll("](docs/", "](")}

## The run

| Refused: the token to the M address | Paid: the token to the deposit address |
|---|---|
| ![The send screen of ${name}: "Muxed address not supported. ${run.refused.text}" The button is off.](images/wallet-refused.png) | ![The send screen of ${name} after the payment: "Sent!", 1.5 WMOCK to the deposit address.](images/wallet-paid.png) |

The wallet asks its server for the fee with an amount of 0 as soon as it knows the destination. The sample token and the
twin refuse an amount of 0, so the screen says "${run.muxed.shown}". Opening the send settings asks
again with the amount that was typed. After that the deposit address could be paid, and the twin could not.

The run, with the answers of the server and both transactions, is [${WALLET_RUN}](../${WALLET_RUN}). \`./wira verify --offline\`
checks it against the saved transactions, and \`npm run demo:wallet -- --out <folder>\` repeats it.

### From a payment link

A second new account opened a payment link for the same customer. The page created the account on testnet, had the wallet sign for test
tokens, and then for ${fromUnits(run.page.amount, 7)} WMOCK through the twin. The wallet shows such a request as a contract call: its first window names the site, the network and
the fee, and not the recipient, so the page shows the whole recipient, the number and the amount before the button. The wallet can also
list the twin as a token, which it labels "Unverified". \`npm run demo:pay-page -- --url <site> --out <folder>\` repeats this.

### The token with the name

Another new account sent ${fromUnits(run.fixed.amount, 7)} WMOCKM, the second sample token, to the same M address from the send screen. The wallet accepted the
destination, because the parameter is called \`${parameter}\`. This token calls no second contract, so the server prepared the payment.
\`npm run demo:wallet-fixed -- --out <folder>\` repeats it.

## The name next to the measurement

For ${compared.differ} of the ${compared.tokens} custom tokens the name and the measurement say different things.

${summary(compared)}

The [example token](${sources.example}) of the Stellar repositories uses the name \`${parameter}\`. The token standard,
[SEP-41](${sources.standard}), calls the same parameter \`to\`. A contract can use either name, and the name does not
decide whether its event has the id.

## For each token

${walletTable(compared)}

A token that the wallet does not offer an id for can still be paid without one.

## What this does not say

- **Two ways were tried.** Two new accounts used the send screen, and another a payment link of this site, with two sample tokens on testnet and ${name} ${version}. Mainnet, other
  tokens and the phone app were not tried. A later release, or a change on the server of the wallet, can change the result.
- **The server's rule protects users.** A transfer that also signs for a second contract could hide something, and the wallet cannot tell.
- **It is a compatibility note.** A wallet that blocks these payments protects its users from the tokens that refuse an id.
- **It is not a count of losses.** ${customTagsSentence(tags)}
- **The results are simulations at one moment.** A token team can upgrade its contract.

## Repeat it

\`\`\`sh
npm run compare:wallet             # the rule for \`${parameter}\` next to each measurement; reads this repository only
./wira check <contract>            # measure one token again on ${atlas.network}
npm run demand:custom              # read the real transfers again, while the endpoints keep them (about seven days)
\`\`\``;
}

/** The pairs that a text may state besides those of the atlas. */
export function walletFacts({ tokens, acceptsW, offered, offeredAndDropped, notOfferedButNamed, differ }: WalletComparison): string[] {
  return [...[acceptsW, offered, notOfferedButNamed, differ].map((n) => `${n} of ${tokens}`), `${offeredAndDropped} of ${offered}`];
}
