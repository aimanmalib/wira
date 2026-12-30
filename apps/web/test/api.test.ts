import { isMeasurementFile, type SavedMeasurement, type TokenRecord } from "@wira/core";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import settings from "../../../wira.config.json" with { type: "json" };
import { GET as getAtlas } from "../app/api/atlas.json/route";
import { GET as getCheck } from "../app/api/check/route";
import { GET as health } from "../app/api/healthz/route";
import { atlas } from "../lib/atlas";
import { checkHandler } from "../lib/check-handler";
import { CheckService } from "../lib/check-service";
import { problems } from "./schemas";

const root = new URL("../../../", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, root), "utf8");
const recorded = readdirSync(new URL("fixtures/", root))
  .filter(isMeasurementFile)
  .map((name) => (JSON.parse(read(`fixtures/${name}`)) as SavedMeasurement).record);
const { contract } = settings.networks.mainnet.probe;

const request = (token: string) => new Request(`http://site/api/check?${new URLSearchParams({ token })}`);

/** The handler and the service as the site uses them, with a recorded measurement instead of the network. */
function api(measure: () => Promise<TokenRecord>, limits = {}) {
  const service = new CheckService(measure, { ...settings.web, ...limits });
  return checkHandler({ service, networks: ["mainnet"], findClient: () => "visitor", onError: () => {} });
}

describe("calls from another site", () => {
  const open = (response: Response) => {
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Access-Control-Expose-Headers")).toBe("Retry-After");
  };

  it("may read the atlas and a verdict", async () => {
    open(getAtlas());
    const response = await api(async () => recorded[0]!)(request(contract));
    expect(response.status).toBe(200);
    open(response);
  });

  it("may read that the site is up, and which scan it shows", async () => {
    const response = health();
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok", ledger: atlas.ledger });
  });

  it("may read why there is no verdict: 400, 429, 500 and 502", async () => {
    const answers = [
      [400, await getCheck(request("SolvBTC"))],
      [429, await api(async () => recorded[0]!, { checksPerMinute: 0 })(request(contract))],
      [500, await api(() => Promise.reject(new TypeError()))(request(contract))],
      [502, await api(() => new Promise(() => {}), { timeoutMs: 1 })(request(contract))],
    ] as const;
    for (const [status, response] of answers) {
      expect(response.status).toBe(status);
      open(response);
      expect(problems("check", await response.json())).toEqual([]);
    }
  });
});

describe("the schemas", () => {
  it("describe the atlas as it is served, and each of its rows", async () => {
    expect(problems("atlas", await getAtlas().json())).toEqual([]);
    for (const token of atlas.tokens) expect(problems("token", token)).toEqual([]);
  });

  it("describe an answer for each recorded measurement", async () => {
    expect(recorded.length).toBeGreaterThan(2);
    for (const record of recorded) {
      const answer = await (await api(async () => record)(request(record.contract))).json();
      expect(answer.schema).toBe(2);
      expect(problems("check", answer)).toEqual([]);
    }
  });

  it.each<[string, (record: any) => void]>([
    ["a missing verdict", (record) => delete record.verdict.m],
    ["an unknown verdict", (record) => (record.verdict.w = "accepted")],
    ["a field nobody described", (record) => (record.score = 5)],
    ["another version", (record) => (record.schema = 1)],
    ["a ledger as text", (record) => (record.ledger = String(record.ledger))],
    ["a contract that is not one", (record) => (record.contract = "SolvBTC")],
    ["a simulation without its control", (record) => delete record.dynamic.contract_dest.control],
    ["a simulation that does not say whom it paid", (record) => delete record.dynamic.contract_dest.to],
    ["a custom token without its declared parameters", (record) => (record.static = null)],
  ])("refuse %s", async (_, damage) => {
    const record = atlas.tokens.find(({ kind, dynamic }) => kind === "custom" && dynamic.contract_dest !== null)!;
    const answer = await (await api(async () => record)(request(record.contract))).json();
    expect(problems("check", answer)).toEqual([]);
    damage(answer);
    expect(problems("check", answer)).not.toEqual([]);
  });

  it("refuse an atlas with a damaged row or total", () => {
    const row = structuredClone(atlas);
    row.tokens[3]!.basis.w = "guess" as never;
    expect(problems("atlas", row)).not.toEqual([]);
    const extra = structuredClone(atlas);
    Object.assign(extra.tokens[3]!, { score: 5 });
    expect(problems("atlas", extra)).not.toEqual([]);
    const total = structuredClone(atlas) as any;
    delete total.totals.w.verdicts.rejects;
    expect(problems("atlas", total)).not.toEqual([]);
  });
});

describe("docs/api.md", () => {
  const text = read("docs/api.md");
  const block = (language: string) => new RegExp(`\`\`\`${language}\\n([\\s\\S]+?)\\n\`\`\``).exec(text)![1]!;

  it("shows the example that the tests run", () => {
    expect(block("ts")).toBe(read("examples/check-before-send.ts").trim());
  });

  it("shows a whole answer that agrees with the atlas", () => {
    const shown = JSON.parse(block("json"));
    expect(problems("check", shown)).toEqual([]);
    const { wasm_hash, static: spec, verdict, basis } = atlas.tokens.find(({ contract }) => contract === shown.contract)!;
    expect(shown).toMatchObject({ wasm_hash, static: spec, verdict, basis });
  });

  it("shows the start of the atlas as it is served", async () => {
    const start = block("text");
    expect(start).toContain('"ledger":');
    expect((await getAtlas().text()).startsWith(start)).toBe(true);
  });

  it("names every verdict and every error of the schemas", () => {
    const { $defs: tokens } = JSON.parse(read("docs/schema/token.schema.json"));
    const { $defs: checks } = JSON.parse(read("docs/schema/check.schema.json"));
    for (const name of [...tokens.verdict.enum, ...checks.failure.properties.error.enum]) expect(text).toContain(`\`${name}\``);
  });

  it("gives the limits of the configuration", () => {
    const { checksPerMinute, concurrentChecks, cacheMs, timeoutMs } = settings.web;
    expect(text).toContain(`can start ${checksPerMinute} new measurements a minute, and the site runs ${concurrentChecks} at a time`);
    expect(text).toContain(`kept for ${cacheMs / 60_000} minutes`);
    expect(text).toContain(`stops after ${timeoutMs / 1000}.`);
  });
});
