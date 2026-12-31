import { readFileSync } from "node:fs";
import type { CustomTags } from "@wira/core";
import { describe, expect, it } from "vitest";
import { loadAtlas, loadAtlasEvidence } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { repoPath } from "../src/files.js";
import { loadCustomTags, loadWallet } from "../src/wallet-files.js";
import { customTagsSentence, placeWalletNote, WALLET_GUIDE, walletFacts, walletNote } from "../src/wallet-text.js";

const atlas = loadAtlas();
const page = readFileSync(repoPath(WALLET_GUIDE), "utf8");
const readme = readFileSync(repoPath("README.md"), "utf8");
const { wallet, compared, tags, report, run } = loadWallet(atlas);
const check = (text: string) => unsupportedClaims(text, atlas, undefined, undefined, [], walletFacts(compared));

describe("the texts about the wallet", () => {
  it("are what the atlas and its evidence give", () => {
    expect(`${report}\n`).toBe(page);
    expect(placeWalletNote(readme, walletNote(compared, wallet, run))).toBe(readme);
  });

  it("change when one parameter in the evidence has another name", () => {
    const evidence = loadAtlasEvidence();
    const token = evidence.find(({ evidence: { contract } }) => compared.rows.find((row) => row.contract === contract)?.offered)!;
    const { inputs } = token.evidence.transfer_spec as { inputs: { name: string }[] };
    inputs.find(({ name }) => name === wallet.parameter)!.name = "to";
    const edited = loadWallet(atlas, evidence);
    expect(edited.compared.offered).toBe(compared.offered - 1);
    expect(`${edited.report}\n`).not.toBe(page);
  });

  it("hold only counts that the comparison gives", () => {
    const { tokens, offered, offeredAndDropped, notOfferedButNamed, differ, acceptsW } = compared;
    expect(check(page)).toEqual([]);
    for (const n of [offered, notOfferedButNamed, differ, acceptsW]) expect(check(`${n} of the ${tokens}`)).toEqual([]);
    expect(check(`${offeredAndDropped} of the ${offered}`)).toEqual([]);
    expect(check(`${offeredAndDropped + 1} of the ${offered}`)).toHaveLength(1);
    expect(unsupportedClaims(`${offeredAndDropped} of the ${offered}`, atlas)).toHaveLength(1);
  });

  it("say what the app did and did not do, and give no verdict on the wallet", () => {
    for (const text of [page, walletNote(compared, wallet, run)]) {
      expect(text).toContain(`"${run.refused.text}"`);
      expect(text).toContain("This screen cannot pay it.");
      expect(text).toContain(`"${run.muxed.answer}"`);
      for (const hash of [run.deposit.tx, run.deposit.sweep_tx, run.page.tx]) expect(text).toContain(`/testnet/tx/${hash}`);
      expect(text).not.toMatch(/\b(bugs?|broken|wrong|vulnerab\w*)\b/i);
    }
  });
});

describe("ids in real transfers", () => {
  it("were counted over the transfers and the ledgers of the atlas", () => {
    const { window, sample, tokens } = atlas;
    expect([tags.from_ledger, tags.to_ledger]).toEqual([window.from_ledger, window.to_ledger]);
    expect(tags.tokens.map(({ contract, transfers }) => [contract, transfers])).toEqual(
      sample.custom.map((contract) => [contract, tokens.find((token) => token.contract === contract)!.activity!.transfers]),
    );
  });

  it("are stated in the limits as they were counted", () => {
    const limits = readFileSync(repoPath("docs/limits.md"), "utf8").replace(/\s+/g, " ");
    expect(limits).toContain(customTagsSentence(loadCustomTags()));
    const some: CustomTags = { ...tags, transfers: 1234, tagged: 5, calls_read: 7, tokens: tags.tokens.slice(0, 2) };
    expect(customTagsSentence(some)).toMatch(/^Of the 1,234 transfers of these 2 tokens .*, 5 carried an id\. .* the 7 signed /);
  });
});
