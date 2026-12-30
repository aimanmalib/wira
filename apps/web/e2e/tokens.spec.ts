import { expect, test, type Page } from "@playwright/test";
import { atlas, en, expectLayout, openEverything, unfold, watch } from "./helpers";
import supplies from "../../../atlas/supply.json" with { type: "json" };
import { entryOf, choose, EVERYTHING } from "../lib/atlas-filter";

const NARROW = { width: 320, height: 640 };
const custom = atlas.tokens.filter(({ contract }) => atlas.sample.custom.includes(contract));
const measured = (verdict: string) => custom.find((token) => token.verdict.w === verdict && token.basis.w === "simulation")!;
const rowsOf = (page: Page) => page.locator("[data-view=token] li[data-contract]");
const contractsOf = (page: Page) => rowsOf(page).evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.contract));
const expected = (choice: Partial<typeof EVERYTHING>) =>
  choose(custom.map(entryOf), { ...EVERYTHING, ...choice }).map(({ contract }) => contract);

test("the atlas is searched, filtered and ordered, and the census above it does not change", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  expect(await contractsOf(page)).toEqual(expected({}));

  await unfold(page, "[data-view=token] select");
  await page.getByLabel(en.filter.result).selectOption("drops");
  expect(await contractsOf(page)).toEqual(expected({ result: "drops" }));
  await page.getByLabel(en.filter.order).selectOption("name");
  expect(await contractsOf(page)).toEqual(expected({ result: "drops", order: "name" }));
  const small = page.getByRole("checkbox");
  await small.check();
  const left = expected({ result: "drops", order: "name", atLeast: atlas.window.small_below });
  expect(await contractsOf(page)).toEqual(left);
  await expect(page.getByTestId("shown")).toHaveText(`Tokens shown: ${left.length} of ${custom.length}`);

  const { contract } = measured("rejects");
  await page.getByLabel(en.filter.search).fill(contract.slice(0, 12).toLowerCase());
  await expect(page.getByTestId("no-match")).toBeVisible();
  await page.setViewportSize(NARROW);
  await expectLayout(page);
  await page.getByRole("button", { name: en.filter.reset }).click();
  // At this width the filters are folded, unless the test began on a phone and opened them.
  await unfold(page, "[data-view=token] select");
  await expect(small).not.toBeChecked();
  expect(await contractsOf(page)).toEqual(expected({}));
  await page.getByLabel(en.filter.search).fill(contract.slice(0, 12).toLowerCase());
  expect(await contractsOf(page)).toEqual([contract]);
  expect(await page.getByRole("heading", { level: 1 }).textContent()).toBe(title);
  await expectLayout(page);
  log.expectClean();
});

test("on a phone each token is a card, on a wide screen a row of one table", async ({ page }) => {
  await page.goto("/");
  const gap = async () => {
    const [first, second] = [(await rowsOf(page).nth(0).boundingBox())!, (await rowsOf(page).nth(1).boundingBox())!];
    return second.y - first.y - first.height;
  };
  await page.setViewportSize({ width: 480, height: 800 });
  expect(await gap()).toBeGreaterThan(4);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await gap()).toBeLessThan(1);
});

test("every token of the atlas has a link in both views, and each link has a page", async ({ page, request }) => {
  await page.goto("/");
  const paths = (view: string) =>
    page.locator(`${view} a[href^="/token/"]`).evaluateAll((links) => links.map((link) => link.getAttribute("href")!).sort());
  const all = await paths("#atlas");
  expect(new Set(all)).toEqual(new Set(atlas.tokens.map(({ contract }) => `/token/${contract}`)));
  expect(await paths("[data-view=build]")).toEqual(await paths("[data-view=token]"));
  const answers = await Promise.all([...new Set(all)].map(async (path) => (await request.get(path)).status()));
  expect(new Set(answers)).toEqual(new Set([200]));
  for (const path of [`/token/${atlas.probe.account}`, "/token/SolvBTC", `/token/${measured("rejects").contract.toLowerCase()}`]) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

for (const verdict of ["tags_id", "drops_id", "rejects"] as const) {
  test(`the page of a token with ${verdict} shows both results and both payments, down to 320 px`, async ({ page }) => {
    const log = watch(page);
    const record = measured(verdict);
    await page.goto("/");
    await page.getByLabel(en.filter.search).fill(record.contract);
    await rowsOf(page).locator("summary").click();
    await rowsOf(page).locator('a[href^="/token/"]').click();
    await expect(page).toHaveURL(new RegExp(`/token/${record.contract}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.token.title[verdict].replace("{symbol}", record.symbol!));
    for (const [to, pair] of [["w", record.dynamic.contract_dest], ["m", record.dynamic.account_dest]] as const) {
      const part = page.locator(`[data-destination=${to}]`);
      await expect(part).toHaveAttribute("data-verdict", record.verdict[to]);
      await expect(part.getByText(en.check.plain)).toBeVisible();
      await expect(part.getByText(pair!.muxed.ok ? en.check.succeeds : en.check.fails, { exact: true }).last()).toBeVisible();
      if (pair!.muxed.error) await expect(part.getByText(pair!.muxed.error)).toBeVisible();
    }
    await expect(page.getByText(record.reproduce)).toBeVisible();
    const badge = page.getByAltText(en.token.badgeAlt);
    expect(await badge.evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth))).toBeGreaterThan(0);
    await expect(page.getByRole("link", { name: en.token.fix })).toHaveCount(verdict === "tags_id" ? 0 : 1);
    await expectLayout(page);
    await page.setViewportSize(NARROW);
    await expectLayout(page);
    log.expectClean();
  });
}

test("a token measured again on its page is compared with the atlas, and a failure keeps the result", async ({ page }) => {
  const record = measured("rejects");
  const answer = (status: number, body: object) => page.route("**/api/check?*", (route) => route.fulfill({ status, json: body }));
  const again = page.getByRole("button", { name: en.check.again });
  await page.goto(`/token/${record.contract}`);
  await answer(502, { error: "unreachable" });
  await again.click();
  await expect(page.getByText(en.failure.unreachable)).toBeVisible();
  await expect(page.locator("[data-destination=w]")).toHaveAttribute("data-verdict", "rejects");

  await page.unroute("**/api/check?*");
  const fresh = { ...record, ledger: record.ledger + 9, checked_at: "2026-12-28T20:00:00.000Z", cache: "miss" };
  await answer(200, fresh);
  const asked = page.waitForRequest("**/api/check?*");
  await again.click();
  expect(new URL((await asked).url()).searchParams.get("token")).toBe(record.contract);
  await expect(page.locator("[data-measure=done]")).toContainText(en.token.same.replace("{ledger}", String(record.ledger)));
  await expect(page.locator("[data-measure=done]")).toContainText(String(fresh.ledger));

  await page.unroute("**/api/check?*");
  const { dynamic, verdict } = measured("tags_id");
  await answer(200, { ...fresh, dynamic, verdict });
  await again.click();
  await expect(page.locator("[data-measure=done]")).toContainText(en.token.changed.replace("{ledger}", String(record.ledger)));
  await expect(page.locator("[data-destination=w]")).toHaveAttribute("data-verdict", "tags_id");
});

test("each row shows the supply that its token reported, the page of the token gives its ledger, and 320 pixels hold both", async ({ page }) => {
  const log = watch(page);
  await page.setViewportSize(NARROW);
  await page.goto("/");
  const reported = supplies.tokens.filter(({ supply }) => supply !== null);
  await expect(rowsOf(page).locator("[data-supply]")).toHaveCount(reported.length);
  await expect(rowsOf(page)).toHaveCount(custom.length);
  await expect(page.locator("#atlas").getByText(en.supply.noLabel)).toHaveCount(custom.filter(({ label }) => label === null).length);
  await openEverything(page);
  await expectLayout(page);

  const longest = reported.toSorted((a, b) => b.supply!.length - a.supply!.length)[0]!;
  const shown = await rowsOf(page).and(page.locator(`[data-contract=${longest.contract}]`)).locator("[data-supply]").getAttribute("data-supply");
  await page.goto(`/token/${longest.contract}`);
  await expect(page.getByText(en.supply.reading.replace("{supply}", shown!).replace("{ledger}", String(longest.ledger)))).toBeVisible();
  await expectLayout(page);
  log.expectClean();
});
