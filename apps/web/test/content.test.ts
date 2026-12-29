import { SAC_LABEL, summarizeBuilds, VERDICT_LABELS, encodeMuxed, type Atlas } from "@wira/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import settings from "../../../wira.config.json" with { type: "json" };
import { splitMuxed } from "../lib/address";
import { atlas, buildsFinding, examples, headline, rows } from "../lib/atlas";
import { site } from "../lib/site";
import { createText, t } from "../lib/text";

const change = (edit: (copy: Atlas) => void): Atlas => {
  const copy = structuredClone(atlas);
  edit(copy);
  return copy;
};

describe("headline", () => {
  it("states the totals of the atlas", () => {
    const same = change(({ totals, window }) => {
      Object.assign(window, { from_ledger: 1000, to_ledger: 101_000 });
      totals.custom_tokens = 12;
      Object.assign(totals.w, { cannot_be_paid: 9, confirmed_by_simulation: 5, confirmed_by_spec: 4 });
      totals.m = structuredClone(totals.w);
    });
    expect(headline(same).title).toMatch(/^9 of the 12 custom tokens that moved on Stellar mainnet in the last 100,000 ledgers /);
    expect(headline(same).split).toMatch(/^5 confirmed by simulation, 4 by /);
  });

  it("gives W and M separate figures when they differ", () => {
    const apart = change(({ totals }) => {
      totals.custom_tokens = 12;
      Object.assign(totals.w, { cannot_be_paid: 9, confirmed_by_simulation: 5, confirmed_by_spec: 4 });
      Object.assign(totals.m, { cannot_be_paid: 8, confirmed_by_simulation: 6, confirmed_by_spec: 2 });
    });
    const { title, split } = headline(apart);
    expect(title).toContain("Of the 12 custom tokens that moved");
    expect(title).toContain("9 cannot be paid to a W address and 8 cannot be paid to an M address");
    expect(split).toMatch(/^W: 5 confirmed .* M: 6 confirmed /);
  });
});

describe("buildsFinding", () => {
  it("states the summary of the builds, and counts the refusals when not every build refuses", () => {
    const summary = { ...summarizeBuilds(atlas, 2), busiest_share: 41.5, busiest_refusing: 2 };
    expect(buildsFinding(atlas, summary)).toContain(`on ${summary.builds.length} builds`);
    expect(buildsFinding(atlas, summary)).toMatch(/The 2 busiest builds emitted 41\.5% .* each of them refuses/);
    expect(buildsFinding(atlas, { ...summary, busiest_refusing: 1 })).toMatch(/ and 1 of them refuse both/);
  });
});

describe("atlas rows", () => {
  it("follows the order of the sample and reports a missing row", () => {
    const contracts = [...atlas.sample.custom].reverse();
    expect(rows(atlas, contracts).map(({ contract }) => contract)).toEqual(contracts);
    expect(() => rows(atlas, ["CMISSING"])).toThrow("CMISSING");
  });

  it("offers examples with different verdicts, each confirmed by simulation", () => {
    const picked = rows(atlas, examples(atlas, 3).map(({ contract }) => contract));
    expect(picked.length).toBeGreaterThan(0);
    expect(new Set(picked.map(({ verdict }) => verdict.w)).size).toBe(picked.length);
    expect(picked.every(({ basis }) => basis.w === "simulation")).toBe(true);
  });
});

describe("public sources", () => {
  it("are quoted in the README as on the site", () => {
    const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8").replace(/\s+/g, " ");
    expect(site.issues.length).toBeGreaterThan(0);
    for (const { project, title, url } of site.issues) expect(readme).toContain(`- ${project}: ["${title}"](${url})`);
    expect(readme).toContain(`"${site.quote.text}"`);
    expect(readme).toContain(`[${site.quote.project}](${site.quote.url})`);
  });
});

describe("splitMuxed", () => {
  it.each(["contract", "account"] as const)("marks every character the id can change, for a %s", (kind) => {
    const base = settings.networks.mainnet.probe[kind];
    const empty = splitMuxed(encodeMuxed(base, 0n));
    const full = splitMuxed(encodeMuxed(base, 2n ** 64n - 1n));
    expect(empty.before).toBe(full.before);
    expect([...empty.id].every((character, i) => character !== full.id[i])).toBe(true);
    expect(empty.before + empty.id + empty.after).toBe(encodeMuxed(base, 0n));
  });
});

describe("text", () => {
  it("names the verdicts as the command line tool does", () => {
    for (const [verdict, label] of Object.entries(VERDICT_LABELS)) expect(t(`verdict.${verdict}`)).toBe(label);
    expect(t("verdict.sac")).toBe(SAC_LABEL);
  });

  it("refuses an unknown key and a missing value", () => {
    const text = createText({ a: { b: "{count} rows" } });
    expect(text("a.b", { count: 12345 })).toBe("12,345 rows");
    expect(() => text("a.b")).toThrow("count");
    expect(() => text("a.c")).toThrow("a.c");
    expect(() => text("a")).toThrow("a");
  });
});
