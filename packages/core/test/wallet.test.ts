import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Verdict } from "../src/classify.js";
import type { SavedMeasurement } from "../src/evidence.js";
import type { Atlas } from "../src/stats.js";
import { compareWallet, readWalletConfig } from "../src/wallet.js";

const setup = (tokens: [name: string, m: Verdict, w?: Verdict][]) => {
  const rows = tokens.map(([, m, w = m], i) => ({ contract: `C${i}`, symbol: `T${i}`, verdict: { m, w } }));
  const atlas = { sample: { custom: rows.map(({ contract }) => contract) }, tokens: rows } as unknown as Atlas;
  const saved = tokens.map(([name], i) => ({
    evidence: { contract: `C${i}`, transfer_spec: { name: "transfer", inputs: [{ name: "from" }, { name }, { name: "amount" }] } },
  })) as unknown as SavedMeasurement[];
  return { atlas, saved };
};
const compare = (...tokens: Parameters<typeof setup>[0]) => {
  const { atlas, saved } = setup(tokens);
  return compareWallet(atlas, saved, "to_muxed");
};

describe("compareWallet", () => {
  it("sets the name of the parameter against the measured result", () => {
    const compared = compare(["to_muxed", "tags_id"], ["to_muxed", "drops_id"], ["to_muxed", "rejects"], ["to", "tags_id"], ["to", "drops_id"], ["to", "rejects_static"]);
    expect(compared.rows.map(({ agrees }) => agrees)).toEqual([true, false, false, false, true, true]);
    expect(compared).toMatchObject({ tokens: 6, offered: 3, offeredAndDropped: 1, notOffered: 3, notOfferedButNamed: 1, differ: 3 });
  });

  it("counts a result that was not confirmed neither for nor against the rule", () => {
    const compared = compare(["to_muxed", "accepts_static"], ["to", "unknown"]);
    expect(compared.rows.map(({ agrees }) => agrees)).toEqual([null, null]);
    expect(compared.differ).toBe(0);
  });

  it("counts W addresses by their own result", () => {
    expect(compare(["to", "rejects", "tags_id"], ["to", "rejects", "drops_id"], ["to", "tags_id", "accepts_static"])).toMatchObject({ acceptsW: 2, namesW: 1 });
  });

  it("fails for a token without saved evidence", () => {
    const { atlas, saved } = setup([["to", "tags_id"], ["to", "tags_id"]]);
    expect(() => compareWallet(atlas, saved.slice(1), "to_muxed")).toThrow("C0 has no saved transfer spec");
  });
});

describe("readWalletConfig", () => {
  const load = () => JSON.parse(readFileSync(new URL("../../../wira.config.json", import.meta.url), "utf8"));
  it("names what is missing", () => {
    expect(readWalletConfig(load()).parameter).not.toBe("");
    const nameless = load();
    delete nameless.wallet.parameter;
    expect(() => readWalletConfig(nameless)).toThrow("wallet.parameter is missing");
    const keys = Object.keys(load().wallet.sources);
    expect(keys).toContain("plainRule");
    for (const key of keys) {
      const unlinked = load();
      unlinked.wallet.sources[key] = "pull/1";
      expect(() => readWalletConfig(unlinked)).toThrow(`wallet.sources.${key} needs a URL`);
    }
  });
});
