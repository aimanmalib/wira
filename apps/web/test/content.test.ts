import { SAC_LABEL, summarizeBuilds, VERDICT_LABELS, encodeMuxed, type Atlas, type ExchangePayments, type FanIn, type Verdict } from "@wira/core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import settings from "../../../wira.config.json" with { type: "json" };
import { questions } from "../components/questions-section";
import { splitMuxed } from "../lib/address";
import { atlas, buildsFinding, customTags, examples, headline, rows, tally } from "../lib/atlas";
import { site } from "../lib/site";
import { createText, t } from "../lib/text";
import en from "../messages/en.json" with { type: "json" };
import { walletComparison, walletRows } from "../lib/wallet";

const change = (edit: (copy: Atlas) => void): Atlas => {
  const copy = structuredClone(atlas);
  edit(copy);
  return copy;
};

describe("headline", () => {
  const figures = (destination: Atlas["totals"]["w"], tags: number, simulated: number, spec: number, drops: number) => {
    Object.assign(destination, { cannot_be_paid: simulated + spec, confirmed_by_simulation: simulated, confirmed_by_spec: spec });
    Object.assign(destination.verdicts, { tags_id: tags, rejects: simulated, rejects_static: spec, drops_id: drops });
  };

  it("states the totals of the atlas", () => {
    const same = change(({ totals }) => {
      totals.custom_tokens = 12;
      figures(totals.w, 2, 5, 3, 1);
      totals.m = structuredClone(totals.w);
    });
    const { title, card, split } = headline(same);
    expect(title).toMatch(/^2 of the 12 custom tokens active on Stellar mainnet can carry /);
    expect(card).toMatch(/^8 refuse .* 1 take the payment and drop the id/);
    expect(split).toMatch(/^Of the 8 that refuse, 5 are confirmed by simulation and 3 by /);
  });

  it("gives W and M separate figures when they differ", () => {
    const apart = change(({ totals }) => {
      totals.custom_tokens = 12;
      figures(totals.w, 2, 5, 3, 1);
      figures(totals.m, 3, 6, 1, 2);
    });
    const { title, card, split } = headline(apart);
    expect(title).toMatch(/^Of the 12 .* 2 can carry a customer id in a W address and 3 in an M address/);
    expect(card).toMatch(/^W: 8 refuse, 1 drop .* M: 7 refuse, 2 drop/);
    expect(split).toMatch(/^W: Of the 8 .* M: Of the 7 /);
    expect(tally(apart).notes[0]).toMatch(/For an M address, 7 refuse and 2 drop/);
  });
});

describe("tally", () => {
  it("has one sign for each custom token, and names the ones that are under no result", () => {
    const [first, second, third, ...rest] = atlas.sample.custom;
    const edited = change((copy) => {
      for (const token of copy.tokens) token.verdict = { w: "drops_id", m: "drops_id" };
      const set = (contract: string, w: Verdict) => (copy.tokens.find((token) => token.contract === contract)!.verdict = { w, m: w });
      set(first!, "rejects_static");
      set(second!, "rejects");
      set(third!, "accepts_static");
      copy.totals.m = structuredClone(copy.totals.w);
    });
    const { groups, notes } = tally(edited);
    expect(groups).toEqual([
      { outcome: "tags", signs: [] },
      { outcome: "refuses", signs: ["rejects", "rejects_static"] },
      { outcome: "drops", signs: rest.map(() => "drops_id") },
    ]);
    expect(notes).toEqual([`Not counted above: 1 (${t("verdict.accepts_static")}).`]);
  });

  it("agrees with the totals", () => {
    const { groups, notes } = tally(atlas);
    const { tags_id, drops_id } = atlas.totals.w.verdicts;
    expect(groups.map(({ signs }) => signs.length)).toEqual([tags_id, atlas.totals.w.cannot_be_paid, drops_id]);
    const left = atlas.totals.custom_tokens - groups.flatMap(({ signs }) => signs).length;
    expect(notes.length > 0).toBe(left > 0);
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
    expect(site.leftOut.length).toBeGreaterThan(0);
    for (const { project, text, url } of site.leftOut) expect(readme).toContain(`- [${project}](${url}): "${text}"`);
    expect(readme).toContain(`"${site.quote.text}"`);
    expect(readme).toContain(`[${site.quote.project}](${site.quote.url})`);
    expect(readme).toContain(`${site.platform.text.replace(/\.$/, "")} ([source](${site.platform.url}))`);
  });

  it("name a platform whose tokens in the atlas all refuse an id, as the page says", () => {
    const tokens = atlas.tokens.filter(({ name, label }) => label?.project === site.platform.project || name?.startsWith(`${site.platform.project} `));
    expect(tokens.length).toBeGreaterThan(0);
    for (const { verdict } of tokens) expect([verdict.w, verdict.m].every((one) => one === "rejects" || one === "rejects_static")).toBe(true);
  });
});

describe("the share of payments into exchanges", () => {
  it("stands next to the sentence that no exchange address received one of the tokens", () => {
    const note = t("demand.note", { date: "2026-12-31" });
    const fanIn = JSON.parse(readFileSync(new URL("../../../atlas/fan-in.json", import.meta.url), "utf8")) as FanIn;
    expect(fanIn.exchanges.received).toBe(0);
    const ledgers = (fanIn.to_ledger - fanIn.from_ledger).toLocaleString("en-US");
    expect(note).toContain(`In ${ledgers} ledgers none of the exchange addresses I read received one of the ${customTags.tokens.length} tokens.`);
  });
});

describe("the questions", () => {
  const answers = Object.fromEntries(questions().map(({ name, values }) => [name, t(`questions.${name}Answer`, values)]));

  it("have a title and an answer each, and no others are left in the texts", () => {
    const parts = questions().flatMap(({ name, href }) => [name, `${name}Answer`, ...(href ? [`${name}Link`] : [])]);
    expect(Object.keys(en.questions).toSorted()).toEqual(["title", ...parts].toSorted());
  });

  it("take their figures from the saved files", () => {
    const { payments } = deployment.deposit_demo;
    const saved = JSON.parse(readFileSync(new URL("../../../atlas/exchanges.json", import.meta.url), "utf8")) as ExchangePayments;
    const sum = (key: "received" | "shared_sender") => saved.addresses.reduce((total, address) => total + address[key], 0).toLocaleString("en-US");
    expect(answers.sender).toContain(`the latest ${sum("received")} payments into ${saved.addresses.length} exchange addresses. ${sum("shared_sender")} of them`);
    const { verdicts, cannot_be_paid } = atlas.totals.w;
    const other = atlas.totals.custom_tokens - verdicts.tags_id - verdicts.drops_id - cannot_be_paid;
    expect(answers.why).toContain(`works for ${verdicts.tags_id} of the ${atlas.totals.custom_tokens} tokens`);
    expect(answers.why).toContain(`${verdicts.drops_id} take the payment and lose the number, ${cannot_be_paid} refuse the address, and ${other} stayed unconfirmed`);
    for (const { sweep_fee } of payments) expect(answers.cost).toContain(`${(Number(sweep_fee) / 1e7).toFixed(4)} XLM`);
    for (const { project } of site.leftOut) expect(answers.today).toContain(project);
  });
});

describe("the wallet note", () => {
  it("draws each custom token once, on the side of the rule it is on", () => {
    const compared = walletComparison(fileURLToPath(new URL("../../..", import.meta.url)));
    const [offered, blocked] = walletRows(compared);
    expect([offered!.signs.length, blocked!.signs.length]).toEqual([compared.offered, compared.notOffered]);
    expect(compared.offered + compared.notOffered).toBe(atlas.totals.custom_tokens);
    expect(offered!.signs.filter((sign) => sign === "drops_id")).toHaveLength(compared.offeredAndDropped);
    expect(blocked!.signs.slice(0, compared.notOfferedButNamed).every((sign) => sign === "tags_id")).toBe(true);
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
