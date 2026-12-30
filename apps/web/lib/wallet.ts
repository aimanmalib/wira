import { readFileSync } from "node:fs";
import { compareWallet, readWalletConfig, type SavedMeasurement, type Verdict, type WalletComparison } from "@wira/core";
import settings from "../../../wira.config.json" with { type: "json" };
import { atlas } from "./atlas";

export const wallet = readWalletConfig(settings);

/** Read once, while the site is built from `apps/web`. A test gives the root of the repository. */
export function walletComparison(root = `${/* turbopackIgnore: true */ process.cwd()}/../..`): WalletComparison {
  const evidence = (contract: string) => `${root}/atlas/evidence/${contract}.json`;
  const saved = atlas.sample.custom.map((contract) => JSON.parse(readFileSync(evidence(contract), "utf8")) as SavedMeasurement);
  return compareWallet(atlas, saved, wallet.parameter);
}

const ORDER: Verdict[] = ["tags_id", "drops_id", "rejects", "rejects_static", "accepts_static", "not_sep41", "unknown"];

/** The tokens on each side of the rule, as signs in one order, so that the two rows can be compared. */
export function walletRows({ rows }: WalletComparison) {
  return ([true, false] as const).map((offered) => ({
    rule: offered ? "offered" as const : "blocked" as const,
    signs: rows.filter((row) => row.offered === offered).map(({ m }) => m).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
  }));
}
