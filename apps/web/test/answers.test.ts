import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { example, exampleAnswers, reach, routes, wayOf } from "../lib/answers";
import { atlas } from "../lib/atlas";
import { site } from "../lib/site";
import { t } from "../lib/text";

const answers = exampleAnswers(fileURLToPath(new URL("../../..", import.meta.url)));
const routeOf = (contract: string) => answers.find((token) => token.contract === contract)?.answer.route;

describe("the answers on the first screen", () => {
  it("cover each tested token once, with the way of the test", () => {
    expect(answers.map(({ contract }) => contract).sort()).toEqual([...atlas.sample.custom].sort());
    for (const { contract, answer } of answers) expect(answer.route).toBe(wayOf(contract));
  });

  it("give an address only when it needs no contract that is missing on mainnet, and never one of testnet", () => {
    for (const { answer } of answers) expect(answer.address === null).toBe(answer.route !== "direct");
    const text = JSON.stringify(answers);
    for (const part of ["router", "deposit_factory", "twin_factory", "sample_twin", "receiver"] as const) expect(text).not.toContain(deployment[part].contract);
    expect(text).not.toContain(deployment.deposit_demo.deposit);
  });

  it("offer the twin for each token that needs a contract of Wira, because the panel and the table name it", () => {
    const needed = answers.filter(({ answer }) => ["deposit", "router"].includes(answer.route));
    expect(needed.length).toBe(routes.totals.deposit + routes.totals.router);
    for (const { answer } of needed) expect(answer.twin).toMatchObject({ contract: null, address: null, memo: null });
  });

  it("start with a token that has an address, then show the other two ways", () => {
    expect(site.picks.map(routeOf)).toEqual(["direct", "deposit", "router"]);
    expect(answers.find(({ contract }) => contract === site.picks[0])!.answer.address).toMatch(/^M/);
    expect(example.id).toBe(atlas.probe.id);
  });
});

it("the two figures come from the test, and the second one says so", () => {
  const { total, today, withWira } = reach(routes);
  expect([total, today]).toEqual([atlas.totals.custom_tokens, atlas.totals.w.verdicts.tags_id]);
  expect(withWira).toBe(routes.tokens.filter(({ route }) => route !== "none").length);
  expect(t("reach.withWira", { total })).toMatch(/\btested, not sent\b/);
});

it("a token outside the test has no way", () => {
  for (const contract of atlas.sample.sac) expect(wayOf(contract)).toBeNull();
});
