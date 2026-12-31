import { expect, test, type Page } from "@playwright/test";
import { atlas, en, expectLayout, openEverything, unfold, watch } from "./helpers";
import site from "../site.config.json" with { type: "json" };
import { choose, entryOf, EVERYTHING, firstRows } from "../lib/atlas-filter";

/** The most that the closed page may be on an iPhone 13, in CSS pixels. */
const TALLEST = 8000;
const PHONE = { width: 390, height: 664 };

const custom = atlas.tokens.filter(({ contract }) => atlas.sample.custom.includes(contract)).map(entryOf);
const everyRow = choose(custom, EVERYTHING);
const first = firstRows(everyRow, EVERYTHING, site.busiestOnPhone);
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
  const tops = await Promise.all(["main", "run", "try", "demand", "address", "wallets", "census", "atlas", "who", "router", "limits"].map((id) => top(page, id)));
  expect(tops).toEqual(tops.toSorted((a, b) => a - b));
  // The counts are below the first screen, which is about one token and its address.
  await expect(page.getByText(/of the \d+/).locator("visible=true").first()).not.toBeInViewport();
  await expectLayout(page);
  log.expectClean();
});

test("the list starts with the labelled and the busiest tokens, and one button brings the others", async ({ page }) => {
  await page.goto("/");
  await expect(visibleRows(page)).toHaveCount(first.size);
  expect(first.size).toBeLessThan(custom.length);
  for (const { contract } of custom.filter(({ labelled }) => labelled)) await expect(page.locator(`[data-view=token] li[data-contract=${contract}]`)).toBeVisible();
  for (const { contract } of choose(custom, { ...EVERYTHING, order: "most" }).slice(0, site.busiestOnPhone)) {
    await expect(page.locator(`[data-view=token] li[data-contract=${contract}]`)).toBeVisible();
  }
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
  expect(many.length).toBeGreaterThan(first.size + site.busiestOnPhone);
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

test("with everything open the page fits at 320 px, and a wide screen folds nothing", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await openEverything(page);
  await expect(visibleRows(page)).toHaveCount(custom.length);
  await expectLayout(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(visibleRows(page)).toHaveCount(custom.length);
  await expect(page.locator("[data-fold] > :is(h2, h3) > button").locator("visible=true")).toHaveCount(0);
  await expect(page.locator(".phone-folded").first()).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("a phone gets the whole page", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#check form")).toBeVisible();
    await expect(visibleRows(page)).toHaveCount(custom.length);
  });
});
