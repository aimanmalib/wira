import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it, vi } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import routes from "../../../atlas/routes.json" with { type: "json" };
import { problems } from "./schemas";

const root = new URL("../../../", import.meta.url);
const main = fileURLToPath(new URL("packages/cli/dist/main.js", root));
const to = deployment.receiver.contract;
const tokenOf = (route: string) => routes.tokens.find((token) => token.route === route)!.contract;

/** The route as the site runs it: from `apps/web`, on the files of the repository. */
let get: (request: Request) => Response;
beforeAll(async () => {
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(fileURLToPath(new URL("apps/web", root)));
  ({ GET: get } = await import("../app/api/address/route"));
  cwd.mockRestore();
});
const ask = (question: Record<string, string>) => get(new Request(`http://site/api/address?${new URLSearchParams(question)}`));

const QUESTIONS = [
  ["direct", { token: tokenOf("direct"), to, id: "7" }],
  ["direct", { token: tokenOf("direct"), to: deployment.deployer, id: "18446744073709551615", network: "mainnet" }],
  ["deposit", { token: tokenOf("deposit"), to, id: "7" }],
  ["router", { token: tokenOf("router"), to, id: "7" }],
  ["none", { token: tokenOf("none"), to, id: "7" }],
  ["not_measured", { token: deployment.sample_token.contract, to, id: "7" }],
  ["deposit", { token: deployment.sample_token.contract, to, id: "7", network: "testnet" }],
  ["deposit", { token: deployment.sample_token.contract, to: deployment.deployer, id: "7", network: "testnet" }],
  ["direct", { token: deployment.sample_muxed_token.contract, to, id: "7", network: "testnet" }],
] as const;

describe("GET /api/address", () => {
  it.each(QUESTIONS)("gives the answer of the command line, route %s: %o", async (route, question) => {
    const response = ask(question);
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const answer = await response.json();
    expect(answer.route).toBe(route);
    expect(problems("address", answer)).toEqual([]);
    const flags = Object.entries(question).flatMap(([name, value]) => [`--${name}`, value]);
    const { status, stdout } = spawnSync(process.execPath, [main, "address", ...flags, "--json"], { encoding: "utf8" });
    expect(status).toBe(0);
    expect(JSON.parse(stdout)).toEqual(answer);
  });

  it.each([
    ["invalid_token", { to, id: "7" }],
    ["invalid_to", { token: tokenOf("direct"), id: "7" }],
    ["invalid_id", { token: tokenOf("direct"), to }],
    ["invalid_id", { token: tokenOf("direct"), to, id: "18446744073709551616" }],
    ["unknown_network", { token: tokenOf("direct"), to, id: "7", network: "constructor" }],
  ] as [string, Record<string, string>][])("answers %s with status 400 that any site can read", async (error, question) => {
    const response = ask(question);
    expect(response.status).toBe(400);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const answer = await response.json();
    expect(answer).toEqual({ schema: 1, error });
    expect(problems("address", answer)).toEqual([]);
  });

  it("has a schema that refuses an address where there may be none", async () => {
    const answer = await ask({ token: tokenOf("router"), to, id: "7" }).json();
    expect(problems("address", { ...answer, address: to })).not.toEqual([]);
    expect(problems("address", { ...answer, evidence: null })).not.toEqual([]);
    expect(problems("address", { ...answer, score: 1 })).not.toEqual([]);
    const { contract } = deployment.sample_twin;
    expect(problems("address", { ...answer, twin: { ...answer.twin, contract } })).not.toEqual([]);
    expect(problems("address", { ...answer, twin: { ...answer.twin, factory: contract } })).not.toEqual([]);
  });
});

describe("docs/api.md", () => {
  const text = readFileSync(new URL("docs/api.md", root), "utf8");
  const section = text.slice(text.indexOf("## Which address should a customer pay?"), text.indexOf("## A badge for your token"));
  const block = (language: string) => new RegExp(`\`\`\`${language}\\n([\\s\\S]+?)\\n\`\`\``).exec(section)![1]!;

  it("shows the example that the tests run", () => {
    expect(block("ts")).toBe(readFileSync(new URL("examples/address-for-customer.ts", root), "utf8").trim());
  });

  it("shows what its curl command returns", async () => {
    const value = (name: string) => new RegExp(`^${name}=(\\S+)$`, "m").exec(block("sh"))![1]!;
    expect(block("sh")).toContain('curl "https://wira.sasateguh.com/api/address?token=$CONTRACT&to=$TREASURY&id=7"');
    expect(JSON.parse(block("json"))).toEqual(await ask({ token: value("CONTRACT"), to: value("TREASURY"), id: "7" }).json());
  });

  it("names every route and every error of the schema", () => {
    const { $defs } = JSON.parse(readFileSync(new URL("docs/schema/address.schema.json", root), "utf8"));
    for (const name of [...$defs.answer.properties.route.enum, ...$defs.failure.properties.error.enum]) expect(section).toContain(`\`${name}\``);
  });
});
