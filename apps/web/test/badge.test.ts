import { encodeMuxed, type TokenRecord, type Verdict } from "@wira/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import settings from "../../../wira.config.json" with { type: "json" };
import { GET } from "../app/badge/[file]/route";
import tokens from "../design/tokens.json" with { type: "json" };
import { atlas } from "../lib/atlas";
import { badgeOf, drawBadge } from "../lib/badge";
import en from "../messages/en.json" with { type: "json" };

const { contract, account } = settings.networks.mainnet.probe;
const get = (file: string) => GET(new Request(`http://site/badge/${file}`), { params: Promise.resolve({ file }) });
const name = (svg: string) => /aria-label="([^"]*)"/.exec(svg)![1];
const record = (w: Verdict, m: Verdict) => ({ contract, ledger: 1234567, verdict: { w, m } }) as TokenRecord;
const badge = (w: Verdict, m: Verdict) => badgeOf({ tokens: [record(w, m)] }, contract);

describe("GET /badge/<contract>.svg", () => {
  it("answers with an image for every token of the atlas", async () => {
    for (const token of atlas.tokens) {
      const response = await get(`${token.contract}.svg`);
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toMatch(/^image\/svg\+xml/);
      expect(response.headers.get("Cache-Control")).toBe(`public, max-age=${settings.web.badgeCacheSeconds}`);
      expect(await response.text()).toBe(badgeOf(atlas, token.contract));
    }
  });

  it("says that a contract outside the atlas is not measured", async () => {
    const outside = JSON.parse(readFileSync(new URL("../../../deployments/testnet.json", import.meta.url), "utf8")).router.contract;
    const response = await get(`${outside}.svg`);
    expect(response.status).toBe(200);
    expect(name(await response.text())).toBe("muxed: not measured");
  });

  it.each([
    ["text", "SolvBTC.svg"],
    ["a wrong character", `${contract.slice(0, -1)}B.svg`],
    ["an account", `${account}.svg`],
    ["a W address", `${encodeMuxed(contract, "7")}.svg`],
    ["another file type", `${contract}.png`],
    ["no file type", contract],
  ])("answers 400 to %s, and nothing keeps that answer", async (_, file) => {
    const response = await get(file);
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "invalid_address" });
  });
});

describe("the badge", () => {
  const { yes, partial, no } = tokens.color;

  it.each<[Verdict, string, string]>([
    ["tags_id", "muxed: tags id", yes],
    ["drops_id", "muxed: drops id", partial],
    ["rejects", "muxed: rejects", no],
    ["rejects_static", "muxed: rejects (by spec)", no],
    ["accepts_static", "muxed: accepts (by spec)", partial],
  ])("of a token with %s says «%s»", (verdict, text, color) => {
    const svg = badge(verdict, verdict);
    expect(name(svg)).toBe(text);
    expect(svg).toContain(`fill="${color}"`);
    expect(svg).toContain("measured at ledger 1234567");
  });

  it("gives both results when W and M differ, in the colour of the worse one", () => {
    for (const svg of [badge("tags_id", "rejects"), badge("rejects", "tags_id")]) {
      expect(svg).toContain(`fill="${no}"`);
      expect(svg).not.toContain(yes);
    }
    expect(name(badge("tags_id", "rejects"))).toBe("muxed: W tags id, M rejects");
  });

  it("escapes every text it is given", () => {
    const svg = drawBadge("<a>", `"b" & 'c'`, "#000000", "</title><script>");
    expect(svg).toContain('aria-label="&lt;a&gt;: &quot;b&quot; &amp; &#39;c&#39;"');
    expect(svg).toContain("&lt;/title&gt;&lt;script&gt;");
    expect(svg.replace(/&(amp|lt|gt|quot|#39);/g, "")).not.toMatch(/<script|<a>|&/);
  });
});

describe("the texts about the badge", () => {
  const read = (file: string) => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");

  it("show in the README what the badge of that token says", () => {
    const [, alt, shown] = /\[!\[([^\]]+)\]\(https:\/\/[^)]+\/badge\/(C\w+)\.svg\)\]/.exec(read("README.md"))!;
    expect(name(badgeOf(atlas, shown!))).toBe(alt);
  });

  it("name each badge and how long a copy is kept", () => {
    const text = read("docs/api.md");
    const { label, notMeasured, tags_id, drops_id, rejects, rejects_static, accepts_static } = en.badge;
    for (const value of [notMeasured, tags_id, drops_id, rejects, rejects_static, accepts_static]) {
      expect(text).toContain(`\`${label}: ${value}\``);
    }
    expect(text).toContain(`kept for up to ${settings.web.badgeCacheSeconds / 3600} hour`);
  });
});
