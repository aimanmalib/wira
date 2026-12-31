import { readFileSync } from "node:fs";
import type { SavedMeasurement } from "@wira/core";
import { sampleChange, SAMPLES } from "@wira/core/source-change";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import measuredAfter from "../../../fixtures/testnet/sample_muxed_token.json" with { type: "json" };
import walletRun from "../../../fixtures/wallet/varial-5.55.0.json" with { type: "json" };
import measuredBefore from "../../../fixtures/testnet/sample_token.json" with { type: "json" };

/** The two sample tokens: their saved measurement, and where to find the source and every answer. */
export const samples = [
  {
    name: "before",
    saved: measuredBefore as unknown as SavedMeasurement,
    source: SAMPLES.before,
    answers: "fixtures/testnet/sample_token.json",
  },
  {
    name: "after",
    saved: measuredAfter as unknown as SavedMeasurement,
    source: SAMPLES.after,
    answers: "fixtures/testnet/sample_muxed_token.json",
  },
] as const;

/** The payment with an id that went straight to the second token. */
export const payment = deployment.comparison.pay_tx;

/** The payment of the second token that a wallet signed on its own send screen. */
export const fromWallet = walletRun.fixed;

/** What the page says about each hunk, in the order of the source. A test compares the two lengths. */
export const HUNK_NOTES = ["import", "event", "signature", "body"] as const;

/** Read once, while the site is built. */
export function change() {
  return sampleChange((path) => readFileSync(`${/* turbopackIgnore: true */ process.cwd()}/../../${path}`, "utf8"));
}
