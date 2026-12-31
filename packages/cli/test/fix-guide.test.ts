import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { loadAtlas, loadComparison } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { FIX_GUIDE, placeBlocks, placeFix } from "../src/fix-guide.js";
import { repoPath } from "../src/files.js";

const guide = readFileSync(repoPath(FIX_GUIDE), "utf8");
const { before, after } = loadComparison();

describe("the guide for token teams", () => {
  it("shows the change and the reports that the sources and the saved measurements give", () => {
    expect(placeFix(guide)).toBe(guide);
    expect(guide).toContain("+    pub fn transfer(env: Env, from: Address, to_muxed: MuxedAddress, amount: i128) {");
    for (const { record } of [before, after]) expect(guide).toContain(`$ ${record.reproduce}\n`);
  });

  it.each([
    ["a line of the change", "+        match id {", "+        match other {"],
    ["the answer for a build", "W address  Accepts by spec", "W address  Accepts"],
    ["a ledger in a report", `ledger     ${after.record.ledger}`, "ledger     7"],
  ])("is corrected when %s was edited by hand", (_, from, to) => {
    const edited = guide.replace(from, to);
    expect(edited).not.toBe(guide);
    expect(placeFix(edited)).toBe(guide);
  });

  it("reports on the builds that were deployed", () => {
    for (const { evidence } of [before, after]) expect(guide).toContain(`wasm hash  ${evidence.wasm_hash}\n`);
  });

  it("links the deployed contracts, the payment and both saved measurements", () => {
    for (const { contract } of [deployment.sample_token, deployment.sample_muxed_token]) expect(guide).toContain(`/testnet/contract/${contract})`);
    expect(guide).toContain(`/testnet/tx/${deployment.comparison.pay_tx})`);
    for (const file of ["sample_token", "sample_muxed_token"]) expect(guide).toContain(`(../fixtures/testnet/${file}.json)`);
  });

  it("may name the ledgers of its measurements, and no other", () => {
    const ledgers = [before.record.ledger, after.record.ledger];
    expect(unsupportedClaims(guide, loadAtlas(), undefined, undefined, ledgers)).toEqual([]);
    expect(unsupportedClaims(guide, loadAtlas(), undefined, undefined, ledgers.slice(1))).toEqual([
      `"ledger ${ledgers[0]}" is not a ledger in the atlas`,
    ]);
  });
});

describe("filling the blocks of a page", () => {
  it("leaves blocks of another language alone", () => {
    expect(placeBlocks("```sh\na\n```\n\n```text\n```\n", "text", ["b $& c"])).toBe("```sh\na\n```\n\n```text\nb $& c\n```\n");
  });

  it("refuses a page with more or fewer blocks than contents", () => {
    expect(() => placeBlocks("```text\na\n```", "text", ["b", "c"])).toThrow("1 blocks of text for 2");
    expect(() => placeBlocks("```text\na\n```", "text", [])).toThrow("1 blocks of text for 0");
  });
});
