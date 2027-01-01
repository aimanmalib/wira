import { expect, test, type Page } from "@playwright/test";
import { atlas, en, expectLayout, openEverything, pressOpen, unfold, watch } from "./helpers";
import site from "../site.config.json" with { type: "json" };
import { choose, entryOf, EVERYTHING, firstRows } from "../lib/atlas-filter";

/** The most that the closed page may be on an iPhone 13, in CSS pixels. */
const TALLEST = 8000;
/** The same for a screen of 1440 px. */
const TALLEST_WIDE = 9000;
const WIDE = { width: 1440, height: 900 };
/** The parts that a wide screen folds, with the title that opens each and something inside it. */
const FOLDED_WIDE = [
  ["wallets", en.wallet.title, "img"],
  ["router", en.router.title, "dl"],
  ["run-router", en.run.router.title, "ol"],
] as const;
const PHONE = { width: 390, height: 664 };

const custom = atlas.tokens.filter(({ contract }) => atlas.sample.custom.includes(contract)).map(entryOf);
const everyRow = choose(custom, EVERYTHING);
const first = firstRows(everyRow, EVERYTHING, site.listStartsWith);
const rows = (page: Page) => page.locator("[data-view=token] li[data-contract]");
const visibleRows = (page: Page) => rows(page).locator("visible=true").filter({ has: page.locator("summary") });
const more = (page: Page) => page.getByRole("button", { name: en.filter.showAll.replace("{total}", String(custom.length)) });
const top = (page: Page, id: string) => page.locator(`#${id}`).evaluate((element) => element.getBoundingClientRect().top + window.scrollY);

test.beforeEach(({ page }) => page.setViewportSize(PHONE));

test("the closed page is short, and the answers come before the list", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(TALLEST);
  const tops = await Promise.all(["main", "run", "try", "demand", "who", "questions", "address", "wallets", "census", "atlas", "router", "run-router", "limits"].map((id) => top(page, id)));
  expect(tops).toEqual(tops.toSorted((a, b) => a - b));
  // The first screen is about one payment. The signs of all tokens are below it.
  await expect(page.locator("#demand")).not.toBeInViewport();
  await expectLayout(page);
  log.expectClean();
});

test("the list starts with the first rows, and one button brings the others", async ({ page }) => {
  await page.goto("/");
  await expect(visibleRows(page)).toHaveCount(first.size);
  expect(first.size).toBeLessThan(custom.length);
  for (const contract of first) await expect(page.locator(`[data-view=token] li[data-contract=${contract}]`)).toBeVisible();
  await expect(page.getByTestId("shown")).toHaveText(`Tokens shown: ${first.size} of ${custom.length}`, { useInnerText: true });
  await more(page).click();
  await expect(visibleRows(page)).toHaveCount(custom.length);
  await expect(more(page)).toHaveCount(0);
  const next = everyRow.find(({ contract }) => !first.has(contract))!;
  await expect(page.locator(`[data-view=token] li[data-contract=${next.contract}] summary`)).toBeFocused();
});

test("a search finds each token that is folded away", async ({ page }) => {
  await page.goto("/");
  const search = page.getByLabel(en.filter.search);
  for (const { contract } of custom.filter(({ contract }) => !first.has(contract))) {
    await search.fill(contract);
    await expect(visibleRows(page)).toHaveCount(1);
    await expect(visibleRows(page)).toHaveAttribute("data-contract", contract);
  }
  // More matches than the list starts with, and most of them without a label.
  const many = choose(custom, { ...EVERYTHING, query: "a" });
  expect(many.length).toBeGreaterThan(2 * first.size);
  await search.fill("a");
  await expect(visibleRows(page)).toHaveCount(many.length);
  await search.fill("");
  await expect(visibleRows(page)).toHaveCount(first.size);
  await unfold(page, "[data-view=token] select");
  await page.getByLabel(en.filter.result).selectOption("drops");
  await expect(visibleRows(page)).toHaveCount(choose(custom, { ...EVERYTHING, result: "drops" }).length);
});

test("a link opens the folded part that it leads to, also when the page is opened with it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#check form")).toBeHidden();
  await page.getByRole("link", { name: en.answer.measure }).click();
  await expect(page.locator("#check form")).toBeVisible();
  await expect(page.locator("#check")).toBeInViewport();
  const button = page.getByRole("button", { name: en.check.fold });
  await button.click();
  await expect(page.locator("#check form")).toBeHidden();
  // The address of the page did not change, and the link still works.
  await page.getByRole("link", { name: en.answer.measure }).click();
  await expect(page.locator("#check form")).toBeVisible();
  await page.goto("about:blank");
  await page.goto("/#check");
  await expect(page.locator("#check form")).toBeVisible();
});

test("every link inside the page leads to something that can be seen", async ({ page }) => {
  await page.goto("/");
  const hashes = await page.locator("a[href*='#']").evaluateAll((links) =>
    [...new Set(links.filter((link) => (link as HTMLAnchorElement).origin === location.origin).map((link) => (link as HTMLAnchorElement).hash))]);
  expect(hashes).toContain("#atlas");
  for (const hash of hashes) {
    await page.goto("about:blank");
    await page.goto(`/${hash}`);
    await expect(page.locator(hash)).toBeInViewport();
    await expect(page.locator(`${hash} > [data-fold=closed]:only-child`)).toHaveCount(0);
  }
});

test("with everything open the page fits at 320 px, and a wide screen shows every other part", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await openEverything(page);
  await expect(visibleRows(page)).toHaveCount(custom.length);
  await expectLayout(page);
  await page.setViewportSize(WIDE);
  await page.reload();
  await expect(visibleRows(page)).toHaveCount(first.size);
  await more(page).click();
  await expect(visibleRows(page)).toHaveCount(custom.length);
  await expect(page.locator("[data-fold] > :is(h2, h3) > button").locator("visible=true")).toHaveText(FOLDED_WIDE.map(([, title]) => title));
  await expect(page.locator(".phone-folded").first()).toBeVisible();
});

test("a wide screen is short, and the keyboard opens each of its three folded parts", async ({ page }) => {
  const log = watch(page);
  await page.setViewportSize(WIDE);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(TALLEST_WIDE);
  for (const [id, title, inside] of FOLDED_WIDE) {
    const content = page.locator(`#${id} ${inside}`).first();
    await expect(content).toBeHidden();
    await pressOpen(page.getByRole("button", { name: title }), "Enter");
    await expect(content).toBeVisible();
  }
  await expectLayout(page);
  log.expectClean();
});

test("on a wide screen a link to a folded part opens that part only", async ({ page }) => {
  await page.setViewportSize(WIDE);
  for (const [id] of FOLDED_WIDE) {
    await page.goto("about:blank");
    await page.goto(`/#${id}`);
    await expect(page.locator(`#${id}`)).toBeInViewport();
    for (const [other, , inside] of FOLDED_WIDE) await expect(page.locator(`#${other} ${inside}`).first()).toBeVisible({ visible: other === id });
  }
});

test("a phone shows what a wallet does without a press", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#wallets img").first()).toBeVisible();
  await expect(page.getByRole("button", { name: en.wallet.title })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: en.wallet.title })).toBeVisible();
});

test("a question opens with the keyboard, and a wide screen shows every answer", async ({ page }) => {
  await page.goto("/");
  const answers = page.locator("#questions [data-fold] > div");
  await expect(answers.locator("visible=true")).toHaveCount(0);
  const sender = page.getByRole("button", { name: en.questions.sender });
  await pressOpen(sender, "Enter");
  await expect(answers.locator("visible=true")).toHaveCount(1);
  await expect(page.locator("#questions")).toContainText(/[\d,]+ of them came from an address that paid for two or more customer numbers/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(answers.locator("visible=true")).toHaveCount(await answers.count());
  await expectLayout(page);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("a phone gets the whole page", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#check form")).toBeVisible();
    await expect(page.getByText(en.questions.moneyAnswer)).toBeVisible();
    await expect(visibleRows(page)).toHaveCount(custom.length);
  });
  test("a wide screen gets the whole page", async ({ page }) => {
    await page.setViewportSize(WIDE);
    await page.goto("/");
    for (const [id, , inside] of FOLDED_WIDE) await expect(page.locator(`#${id} ${inside}`).first()).toBeVisible();
  });
});
