import type { TokenRecord } from "@wira/core";
import { expect, it } from "vitest";
import { wira } from "./wira.js";

const LIMIT_MS = 20_000;

// One mainnet contract of each class. The payer is found live, so nothing here depends on one account.
it.each([
  ["SolvBTC", "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN", "rejects"],
  ["XAUM", "CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO", "tags_id"],
  ["Comet CPAL", "CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE", "drops_id"],
])("%s: W and M are measured within the limit", (name, contract, verdict) => {
  const start = performance.now();
  const { status, stdout, stderr } = wira("check", contract, "--json");
  const elapsed = Math.round(performance.now() - start);
  expect(status, stderr).toBe(0);
  const record = JSON.parse(stdout) as TokenRecord;
  console.log(`${name}: W ${record.verdict.w}, M ${record.verdict.m}, ledger ${record.ledger}, ${elapsed} ms`);
  expect(record.verdict).toEqual({ w: verdict, m: verdict });
  expect(record.basis).toEqual({ w: "simulation", m: "simulation" });
  expect(elapsed).toBeLessThan(LIMIT_MS);
});
