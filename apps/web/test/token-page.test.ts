import type { TokenRecord, Verdict } from "@wira/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dynamicParams, generateStaticParams } from "../app/token/[contract]/page";
import sitemap from "../app/sitemap";
import { atlas } from "../lib/atlas";
import { siteUrl } from "../lib/site";
import { badgeMarkdown, sameBuild, tokenLead, tokenTitle } from "../lib/token-page";
import en from "../messages/en.json" with { type: "json" };

const [token] = atlas.tokens;
const change = (edit: Partial<TokenRecord>): TokenRecord => ({ ...token!, symbol: "ABC", ...edit });

describe("the page of a token", () => {
  it("exists for each token of the atlas, for no other address, and is in the sitemap", () => {
    expect(generateStaticParams()).toEqual(atlas.tokens.map(({ contract }) => ({ contract })));
    expect(dynamicParams).toBe(false);
    const listed = sitemap().map(({ url }) => url);
    for (const { contract } of atlas.tokens) expect(listed).toContain(`${siteUrl}/token/${contract}`);
    expect(listed).toContain(siteUrl);
  });

  it("has a title, an explanation and a meaning for every verdict", () => {
    for (const verdict of Object.keys(en.badge).filter((key): key is Verdict => key in en.verdict)) {
      const record = change({ kind: "custom", verdict: { w: verdict, m: verdict } });
      expect(tokenTitle(record)).toBe(en.token.title[verdict as keyof typeof en.token.title].replace("{symbol}", "ABC"));
      expect(tokenLead(record)).toBe(en.token.lead[verdict as keyof typeof en.token.lead]);
      expect(en.token.meaning).toHaveProperty(verdict);
    }
  });

  it("does not give one result for W and M when they differ", () => {
    const record = change({ verdict: { w: "tags_id", m: "rejects" } });
    expect(tokenTitle(record)).toBe(en.token.title.apart.replace("{symbol}", "ABC"));
    expect(tokenLead(record)).toBe(en.token.lead.apart);
  });

  it("says that the network implements a Stellar Asset Contract", () => {
    expect(tokenLead(change({ kind: "sac", verdict: { w: "tags_id", m: "tags_id" } }))).toBe(en.token.lead.sac);
  });

  it("names the other tokens with the same code, and none for a contract without code of its own", () => {
    const twin = change({ contract: "CTWIN" });
    const other = change({ contract: "COTHER", wasm_hash: "00" });
    const asset = change({ contract: "CASSET", wasm_hash: null });
    expect(sameBuild({ tokens: [token!, twin, other, asset] }, token!)).toEqual([twin]);
    expect(sameBuild({ tokens: [asset, change({ contract: "CASSET2", wasm_hash: null })] }, asset)).toEqual([]);
  });

  it("gives the badge that the README of this repository shows", () => {
    const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
    const shown = atlas.tokens.filter(({ contract }) => readme.includes(`/badge/${contract}.svg`));
    expect(shown.length).toBeGreaterThan(0);
    for (const record of shown) expect(readme).toContain(badgeMarkdown(record));
  });
});
