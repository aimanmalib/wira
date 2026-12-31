import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ContractNotFoundError, RpcUnreachableError, encodeMuxed, type RouteOutcome, type RpcPool, type TryResult } from "@wira/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import settings from "../../../wira.config.json" with { type: "json" };
import robots from "../app/robots";
import { TryPanel } from "../components/try-panel";
import { atlas } from "../lib/atlas";
import { CheckService, CheckTimeoutError, RateLimitedError } from "../lib/check-service";
import { config } from "../lib/rpc-pools";
import { site } from "../lib/site";
import { t } from "../lib/text";
import { NoHolderError, tryWith } from "../lib/try-answer";
import { tryHandler } from "../lib/try-handler";
import { errorLabel, readTryAnswer } from "../lib/try-view";
import nextConfig from "../next.config";
import { problems } from "./schemas";

const paid = vi.hoisted(() => vi.fn());
vi.mock("@wira/core", async (load) => ({ ...(await load<typeof import("@wira/core")>()), tryPayment: paid }));

const { contract, account } = settings.networks.mainnet.probe;
const [fund] = site.tryPicks as [string, ...string[]];
const outside = settings.try.registry;
const HOLDER = "GBFM2LZ7A6AL4A2OENSZLALYT6UNDHIHTLJQYCPTZV7A4X4BXWPPII3N";
/** An address that would exist in the simulation alone. */
const SIMULATED = "CAMWPDOJ36GACSX3SKXFAZEEUKOIATDWTYOLPESYDCXYSHCIN7FLVXMI";

const names: RouteOutcome = { arrived: true, named: true, error: null };
const arrives: RouteOutcome = { arrived: true, named: false, error: null };
const fails: RouteOutcome = { arrived: false, named: false, error: '{"contract":3}' };
const spiko: TryResult = { ledger: 66289642, plain: arrives, muxed: fails, deposit: fails, twin_w: names, twin_m: names, signers: [HOLDER] };

function api(limits = {}) {
  const service = new CheckService(tryWith({ pool: {} as RpcPool, config, network: "mainnet", builds: {} as never, records: atlas.tokens }), { ...settings.web, ...limits });
  const onError = vi.fn();
  const handle = tryHandler({ service, usualId: "1042", findClient: () => "visitor", onError });
  const get = async (query: Record<string, string>) => {
    const response = await handle(new Request(`http://site/api/try?${new URLSearchParams(query)}`));
    return { status: response.status, headers: response.headers, body: await response.json() };
  };
  return { get, onError };
}

beforeEach(() => {
  paid.mockReset();
  paid.mockResolvedValue({ holder: HOLDER, result: spiko });
});

describe("GET /api/try", () => {
  it("answers for one customer number, and repeats a recent answer from memory", async () => {
    const { get } = api();
    const { status, headers, body } = await get({ token: ` ${fund} `, id: "7" });
    expect([status, headers.get("Access-Control-Allow-Origin"), headers.get("Cache-Control")]).toEqual([200, "*", "no-store"]);
    expect(body).toMatchObject({ schema: 1, network: "mainnet", token: fund, symbol: "eurSAFO", id: "7", ledger: 66289642, signed_by: "payer", cache: "miss" });
    expect(body.today).toEqual({ plain: arrives, muxed: fails });
    expect(body.with_wira).toEqual({ deposit: fails, twin: names });
    expect(problems("try", body)).toEqual([]);
    expect((await get({ token: fund, id: "007" })).body.cache).toBe("hit");
    // Another number is another payment.
    expect((await get({ token: fund })).body).toMatchObject({ id: "1042", cache: "miss" });
    expect(paid).toHaveBeenCalledTimes(2);
    expect(paid.mock.lastCall![4]).toMatchObject({ token: fund, id: "1042", record: { contract: fund } });
  });

  it("answers for a token that is not in the atlas, without a symbol", async () => {
    expect(atlas.tokens.some((token) => token.contract === outside)).toBe(false);
    const { body } = await api().get({ token: outside });
    expect(body).toMatchObject({ token: outside, symbol: null });
    expect(problems("try", body)).toEqual([]);
  });

  it("needs both payments through the twin, and never tells an address that exists in the simulation alone", async () => {
    paid.mockResolvedValue({ holder: HOLDER, result: { ...spiko, twin_m: fails, signers: [HOLDER, SIMULATED] } });
    const { body } = await api().get({ token: fund });
    expect(body.with_wira.twin).toEqual(fails);
    expect(body.signed_by).toBe("others");
    expect(JSON.stringify(body).match(/[GCMW][A-Z2-7]{55,}/g)).toEqual([fund]);
    paid.mockResolvedValue({ holder: HOLDER, result: { ...spiko, signers: [SIMULATED] } });
    expect((await api().get({ token: fund })).body.signed_by).toBe("others");
    paid.mockResolvedValue({ holder: HOLDER, result: { ...spiko, signers: [] } });
    expect((await api().get({ token: fund })).body.signed_by).toBe("nobody");
  });

  it.each([
    ["nothing", {}, "missing_token"],
    ["text that is not an address", { token: "eurSAFO" }, "invalid_address"],
    ["an account", { token: account }, "account_address"],
    ["a W address", { token: encodeMuxed(contract, "7") }, "muxed_address"],
    ["a number that is too large", { token: contract, id: "18446744073709551616" }, "invalid_id"],
    ["a number below zero", { token: contract, id: "-1" }, "invalid_id"],
    ["an empty number", { token: contract, id: "" }, "invalid_id"],
  ])("answers 400 to %s without a payment", async (_, query, error) => {
    const { status, body } = await api().get(query as Record<string, string>);
    expect([status, body]).toEqual([400, { schema: 1, error }]);
    expect(problems("try", body)).toEqual([]);
    expect(paid).not.toHaveBeenCalled();
  });

  it.each([
    [404, "not_found", new ContractNotFoundError("none")],
    [429, "rate_limited", new RateLimitedError(12)],
    [502, "timeout", new CheckTimeoutError("late")],
    [502, "unreachable", new RpcUnreachableError("https://endpoint.example failed")],
    [500, "failed", new TypeError(`internal detail about ${SIMULATED}`)],
  ])("answers %i %s, and nothing about the cause", async (status, error, thrown) => {
    paid.mockRejectedValue(thrown);
    const { get, onError } = api();
    const answer = await get({ token: fund });
    expect([answer.status, answer.body]).toEqual([status, { schema: 1, error }]);
    expect(answer.headers.get("Retry-After")).toBe(status === 429 ? "12" : null);
    expect(onError).toHaveBeenCalledTimes(status === 500 ? 1 : 0);
  });

  it("answers 404 no_holder when nobody holds the token", async () => {
    paid.mockResolvedValue(null);
    const { status, body } = await api().get({ token: fund });
    expect([status, body]).toEqual([404, { schema: 1, error: "no_holder" }]);
    await expect(tryWith({ pool: {} as RpcPool, config, network: "mainnet", builds: {} as never, records: [] })("1", fund)).rejects.toBeInstanceOf(NoHolderError);
  });

  it("is not for search engines, which would spend the calls of the public endpoints", () => {
    expect(robots().rules).toEqual([expect.objectContaining({ disallow: expect.arrayContaining(["/api/try"]) })]);
  });

  it("limits the tries of one visitor", async () => {
    const { get } = api({ checksPerMinute: 1 });
    expect((await get({ token: fund, id: "1" })).status).toBe(200);
    expect(await get({ token: fund, id: "2" })).toMatchObject({ status: 429, body: { error: "rate_limited" } });
  });
});

describe("the schema of a try", () => {
  it.each<[string, (answer: any) => void]>([
    ["a missing way", (answer) => delete answer.with_wira.twin],
    ["a field nobody described", (answer) => (answer.twin_address = SIMULATED)],
    ["a signer by address", (answer) => (answer.signed_by = HOLDER)],
    ["another version", (answer) => (answer.schema = 2)],
    ["a number that is not text", (answer) => (answer.id = 1042)],
  ])("refuses %s", async (_, damage) => {
    const { body } = await api().get({ token: fund });
    expect(problems("try", body)).toEqual([]);
    damage(body);
    expect(problems("try", body)).not.toEqual([]);
  });

  it("has each of its errors in docs/api.md", () => {
    const read = (file: string) => readFileSync(new URL(`../../../docs/${file}`, import.meta.url), "utf8");
    const { $defs } = JSON.parse(read("schema/try.schema.json"));
    for (const name of $defs.failure.properties.error.enum) {
      expect(read("api.md")).toContain(`\`${name}\``);
      expect(t(`failure.${name}`, { seconds: 1 })).not.toBe("");
    }
  });
});

describe("the panel", () => {
  const read = (muxed: RouteOutcome, deposit: RouteOutcome, twin: RouteOutcome) => readTryAnswer({ today: { plain: arrives, muxed }, with_wira: { deposit, twin } });

  it("reads each kind of answer", () => {
    expect(read(names, names, names)).toEqual({ today: "tags_id", withWira: "tags_id", way: "token" });
    expect(read(arrives, names, names)).toEqual({ today: "drops_id", withWira: "tags_id", way: "both" });
    expect(read(fails, names, fails)).toEqual({ today: "rejects", withWira: "tags_id", way: "deposit" });
    expect(read(fails, fails, names)).toEqual({ today: "rejects", withWira: "tags_id", way: "twin" });
    expect(read(fails, fails, fails)).toEqual({ today: "rejects", withWira: "rejects", way: "none" });
    for (const way of ["waiting", "token", "both", "deposit", "twin", "none"]) expect(t(`try.way.${way}`)).not.toBe("");
    for (const signer of ["payer", "nobody", "others"]) expect(t(`try.signedBy.${signer}`)).not.toBe("");
  });

  it.each([
    ['{"wasm_vm":"invalid_action"}', "Error(WasmVm, InvalidAction)"],
    ['{"contract":13}', "Error(Contract, #13)"],
    ['{"context":"invalid_action"}', "Error(Context, InvalidAction)"],
  ])("writes the error %s as the atlas does", (error, label) => {
    expect(errorLabel(error)).toBe(label);
  });

  it("says beside both buttons that nothing is signed or sent", () => {
    for (const key of ["try.time", "reach.time"] as const) expect(t(key)).toContain("Nothing is signed or sent.");
  });

  it("has its builds in the container", () => {
    for (const route of ["/api/try", "/api/try/all"]) expect(nextConfig.outputFileTracingIncludes?.[route]).toContain("../../fixtures/own-wasm/*.wasm");
  });

  it("offers one token for each result of the atlas, and says that it simulates before anything is pressed", () => {
    const found = site.tryPicks.map((pick) => atlas.tokens.find((token) => token.contract === pick)!);
    expect(new Set(found.map(({ verdict }) => verdict.w))).toEqual(new Set(["rejects", "drops_id", "tags_id"]));
    const html = renderToStaticMarkup(createElement(TryPanel, { picks: found.map((token) => ({ contract: token.contract, name: token.symbol! })), id: "1042" }));
    for (const text of [t("try.button"), t("try.time"), t("try.book", { name: "eurSAFO" }), t("try.todayNote", { id: "1042" })]) expect(html).toContain(text);
    expect(html).toContain('data-step="idle"');
    // No contract address is on show before an answer, so none can be paid by mistake.
    expect(html).not.toMatch(/>[^<]*C[A-Z2-7]{55}/);
  });
});
