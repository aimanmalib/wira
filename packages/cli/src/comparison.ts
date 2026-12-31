/** The table of `docs/examples.md` that puts the two sample tokens side by side, written from their saved measurements. */
import type { SavedMeasurement } from "@wira/core";
import { code, outcome, placeSection, signature } from "./worked-examples.js";

const HEADING = "## Before and after the change";
const EXPLORER = "https://stellar.expert/explorer/testnet/contract";

const INTRODUCTION = `For a token team that can upgrade: two mock tokens on testnet, equal except for this change and their names. In the
second one, \`transfer\` takes \`to_muxed: MuxedAddress\`, and its event names the id when there is one. Both were measured by
the code behind \`wira check\`. \`npm run readme:examples\` writes this section from the saved answers.`;

const AFTER = `A payment without an id works as before, and the event it leaves is the same. \`npm run compare:testnet\` repeats both
measurements with a new test key, then sends a payment with an id straight to the second token. The change line by line,
what it means for existing callers and how to test it: [fix.md](fix.md).`;

export interface Compared {
  before: SavedMeasurement;
  after: SavedMeasurement;
}

export function comparisonTable({ before, after }: Compared): string {
  const both = (cell: (saved: SavedMeasurement) => string) => [cell(before), cell(after)];
  const paid = (kind: "contract_dest" | "account_dest", payment: "control" | "muxed") =>
    both(({ record }) => {
      const pair = record.dynamic[kind];
      if (!pair) throw new Error(`${record.contract}: ${kind} was not simulated`);
      return outcome(pair[payment]);
    });
  const rows = [
    ["Contract", ...both(({ record }) => `[${code(record.contract)}](${EXPLORER}/${record.contract})`)],
    ["Source", "[sample-legacy-token](../contracts/sample-legacy-token/src/lib.rs)", "[sample-muxed-token](../contracts/sample-muxed-token/src/lib.rs)"],
    ["Spec", ...both(({ evidence }) => code(signature(evidence.transfer_spec)))],
    ["Pay a contract", ...paid("contract_dest", "control")],
    ["The same contract with an id", ...paid("contract_dest", "muxed")],
    ["Pay an account", ...paid("account_dest", "control")],
    ["The same account with an id", ...paid("account_dest", "muxed")],
    ["Verdict", ...both(({ record: { verdict } }) => `W ${code(verdict.w)}, M ${code(verdict.m)}`)],
    ["Ledger", ...both(({ record }) => String(record.ledger))],
    ["All answers", "[sample_token.json](../fixtures/testnet/sample_token.json)", "[sample_muxed_token.json](../fixtures/testnet/sample_muxed_token.json)"],
  ];
  const title = ["", ...both(({ record }) => code(record.symbol ?? "?"))];
  title[1] = `Before: ${title[1]}`;
  title[2] = `After: ${title[2]}`;
  return [title, ["---", "---", "---"], ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

export function placeComparison(page: string, table: string): string {
  return placeSection(page, HEADING, `${INTRODUCTION}\n\n${table}\n\n${AFTER}`);
}
