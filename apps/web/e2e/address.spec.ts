import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { answerAddress, encodeMuxed } from "@wira/core";
import { loadAddressSources } from "@wira/core/address-files";
import site from "../site.config.json" with { type: "json" };
import { atlas, deployment, en, expectLayout, routes, unfold, watch } from "./helpers";

const [direct, deposit, router] = site.picks as [string, string, string];
const none = routes.tokens.find(({ route }) => route === "none")!.contract;
const OWN = { to: deployment.deployer, id: "18446744073709551615" };
const CONTRACT_ADDRESS = /\bC[A-Z2-7]{55}\b/;

const panel = (page: Page) => page.locator("[data-token]").first();
const answer = (page: Page) => page.getByTestId("answer");
const pick = (page: Page, contract: string) => page.getByLabel(en.answer.token, { exact: true }).selectOption(contract);

async function own(page: Page, { to, id } = OWN) {
  await unfold(page, "input[name=to]");
  await page.getByLabel(en.answer.to).fill(to);
  await page.getByLabel(en.answer.id).fill(id);
  await page.getByRole("button", { name: en.answer.submit }).click();
}

test("the first screen answers for the first token before anything is pressed", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.hero.title);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(panel(page)).toHaveAttribute("data-token", direct);
  const address = page.getByTestId("address");
  await expect(address).toHaveText(encodeMuxed(atlas.probe.account, BigInt(atlas.probe.id)));
  const reason = answer(page).getByText("The token names the id of this M address");
  for (const part of [answer(page).locator("[data-route=direct] > p").first(), address, reason]) await expect(part).toBeInViewport({ ratio: 1 });
  await expect(answer(page)).toContainText(en.answer.example);
  await expect(answer(page).getByRole("button")).toHaveCount(0);
  await expectLayout(page);
  log.expectClean();
});

test("the two figures are drawn with one sign for each token, and the second is called a test", async ({ page }) => {
  await page.goto("/");
  const { tokens, direct: today, none: unreached } = routes.totals;
  for (const [name, count] of [["today", today], ["withWira", tokens - unreached]] as const) {
    const row = page.locator(`[data-reach=${name}]`);
    await expect(row.locator("b")).toHaveText(String(count));
    await expect(row.locator("svg")).toHaveCount(tokens);
    await expect(row.locator(".text-yes")).toHaveCount(count);
  }
  await expect(page.locator("[data-reach=withWira] dt")).toContainText("tested, not sent");
});

test("a token whose contract is not on mainnet gets the way and no address, also for an address of the visitor", async ({ page }) => {
  await page.goto("/");
  for (const [contract, route, ways, section] of [[deposit, "deposit", ["twin", "plain"], "#run"], [router, "router", ["twin"], "#run-router"]] as const) {
    await pick(page, contract);
    await expect(answer(page).locator("[data-own=false]")).toHaveAttribute("data-route", route);
    expect(await answer(page).locator("[data-way]").evaluateAll((found) => found.map((way) => way.getAttribute("data-way")))).toEqual(ways);
    for (const way of ways) await expect(answer(page).locator(`[data-way=${way}]`)).toContainText(en.answer.notYet);
    await expect(answer(page).getByRole("link", { name: en.answer.twin.shown })).toHaveAttribute("href", new RegExp(`^/pay\\?token=${deployment.sample_token.contract}&to=${deployment.deployer}&id=`));
    await expect(answer(page).getByText(en.answer.software)).toHaveCount(route === "router" ? 1 : 0);
    await expectLayout(page);
    await expect(answer(page).getByRole("link", { name: en.answer.testnet })).toHaveAttribute("href", section);
    await expect(page.locator(section)).toHaveCount(1);
    expect(await answer(page).innerText()).not.toMatch(CONTRACT_ADDRESS);
    await own(page);
    await expect(answer(page).locator("[data-own=true]")).toHaveAttribute("data-route", route);
    expect(await answer(page).innerText()).not.toMatch(CONTRACT_ADDRESS);
    await expect(answer(page).getByRole("button")).toHaveCount(0);
    await page.reload();
  }
  await pick(page, none);
  await expect(answer(page)).toContainText(en.answer.none);
  await expect(answer(page)).not.toContainText(en.answer.notYet);
  for (const contract of [none, direct]) {
    await pick(page, contract);
    await expect(answer(page).locator("[data-route]")).toBeVisible();
    await expect(answer(page).locator("[data-way]")).toHaveCount(0);
  }
});

test("where the contracts are on the network, both ways have their address, down to 320 px", async ({ page }) => {
  const sources = loadAddressSources(join(import.meta.dirname, "..", "..", ".."));
  const live = answerAddress(sources, { token: deployment.sample_token.contract, ...OWN, network: "testnet" });
  await page.route("**/api/address?*", (route) => route.fulfill({ json: live }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await own(page);
  const [twin, plain] = [answer(page).locator("[data-way=twin]"), answer(page).locator("[data-way=plain]")];
  await expect(twin.locator("code").first()).toHaveText(deployment.sample_twin.contract);
  await expect(twin.locator("code").nth(1)).toHaveText(encodeMuxed(OWN.to, BigInt(OWN.id)));
  await expect(twin).toContainText(en.answer.twin.never);
  await expect(twin).toContainText("with this memo");
  await expect(plain.locator("code").first()).toHaveText(live.address!);
  await expect(answer(page).getByRole("button")).toHaveText([en.answer.twin.copyContract, en.answer.copy, en.answer.copy, en.pay.link.copy]);
  await expect(answer(page)).not.toContainText(en.answer.notYet);
  await expectLayout(page);
});

test("the address of the visitor can be copied, and goes away as soon as another token is chosen", async ({ page }) => {
  const log = watch(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await own(page);
  await expect(answer(page)).toContainText(encodeMuxed(OWN.to, BigInt(OWN.id)));
  await expect(answer(page).getByRole("button", { name: en.answer.copy })).toBeVisible();
  await expect(answer(page)).not.toContainText(en.answer.example);
  await expectLayout(page);

  let release = () => {};
  await page.route("**/api/address?*", async (route) => {
    await new Promise<void>((done) => (release = done));
    await route.continue();
  });
  await panel(page).getByRole("button", { name: "SolvBTC" }).click();
  await expect(answer(page)).toHaveText(en.answer.asking);
  await expect.poll(() => (release(), answer(page).locator("[data-route=deposit]").count())).toBe(1);
  await expectLayout(page);
  log.expectClean();
});

test("a wrong address or number is explained next to the field, and nothing is given out", async ({ page }) => {
  await page.goto("/");
  for (const [customer, label, message] of [
    [{ to: "SolvBTC", id: "7" }, en.answer.to, en.answer.failure.invalid_to],
    [{ to: direct, id: "7" }, en.answer.to, en.answer.failure.invalid_to],
    [{ to: OWN.to, id: "" }, en.answer.id, en.answer.failure.invalid_id],
    [{ to: OWN.to, id: "18446744073709551616" }, en.answer.id, en.answer.failure.invalid_id],
  ] as const) {
    await own(page, customer);
    await expect(answer(page)).toHaveText(message);
    await expect(page.getByLabel(label)).toBeFocused();
    await expect(page.getByLabel(label)).toHaveAttribute("aria-invalid", "true");
  }
  await page.route("**/api/address?*", (route) => route.abort());
  await own(page);
  await expect(answer(page)).toHaveText(en.answer.failure.offline);
});

test("each custom token of the atlas has its way in the table, and no Stellar Asset Contract has one", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#atlas [data-way]")).toHaveCount(routes.tokens.length);
  for (const { contract, route } of routes.tokens.slice(0, 6)) {
    await expect(page.locator(`#atlas li[data-contract=${contract}] [data-way]`)).toHaveAttribute("data-way", route);
  }
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await expectLayout(page);
  }
});
