import { expect, test, type Page } from "@playwright/test";
import site from "../site.config.json" with { type: "json" };
import { atlas, en, expectLayout, routes, watch } from "./helpers";

const picks = site.tryPicks.map((pick) => atlas.tokens.find(({ contract }) => contract === pick)!);
const [refusing, , dropping, keeping] = picks as [(typeof picks)[0], (typeof picks)[0], (typeof picks)[0], (typeof picks)[0]];
const names = { arrived: true, named: true, error: null };
const arrives = { arrived: true, named: false, error: null };
const fails = { arrived: false, named: false, error: '{"wasm_vm":"invalid_action"}' };

/** An answer for each pick, as the route gives them, so these tests need no Stellar RPC. */
const answerOf = (token: string) => ({
  schema: 1, network: "mainnet", token, symbol: picks.find(({ contract }) => contract === token)!.symbol, id: "1042", ledger: 66_289_752,
  today: { plain: arrives, muxed: token === keeping.contract ? names : token === dropping.contract ? arrives : fails },
  with_wira: { deposit: token === refusing.contract ? fails : names, twin: names },
  signed_by: "payer", seconds: 3.4, checked_at: "2026-12-31T18:00:00.000Z", cache: "miss",
});

const panel = (page: Page) => page.locator("#try");
const row = (page: Page, way: "today" | "withWira") => panel(page).locator(`[data-way=${way}]`);
const signs = async (page: Page) => [await row(page, "today").getAttribute("data-verdict"), await row(page, "withWira").getAttribute("data-verdict")];
const button = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true });

/** The first press can come before the script of the page is ready. A press that is shown late is not made again: its button has another name by then. */
async function press(page: Page, name: string) {
  await expect(async () => {
    if ((await panel(page).getAttribute("data-step")) === "idle") await button(page, name).click({ timeout: 1000 });
    await expect(panel(page)).not.toHaveAttribute("data-step", "idle", { timeout: 500 });
  }).toPass();
}

test("one press shows a real token as it is and with Wira, and says that it is a simulation", async ({ page }) => {
  const log = watch(page);
  const asked: string[] = [];
  await page.route("**/api/try?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    asked.push(`${query.get("token")} ${query.get("id")}`);
    return route.fulfill({ json: answerOf(query.get("token")!) });
  });
  await page.goto("/");
  await expect(button(page, refusing.symbol!)).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page).getByText(en.try.time)).toBeVisible();
  await press(page, en.try.button);
  await expect(panel(page)).toHaveAttribute("data-step", "done");
  expect(await signs(page)).toEqual(["rejects", "tags_id"]);
  await expect(row(page, "today")).toContainText("Error(WasmVm, InvalidAction)");
  await expect(row(page, "withWira").locator("mark")).toHaveText("1042");
  await expect(row(page, "withWira")).toContainText(en.try.way.twin);
  await expect(panel(page).getByRole("heading", { level: 3 })).toHaveText(`${refusing.symbol}, simulated on mainnet`);
  await expect(panel(page)).toContainText("Simulated at ledger 66289752, in 3.4 s. Nothing was signed or sent. In a real payment only the payer signs.");
  await expect(panel(page).locator("code").last()).toHaveText(`./wira try ${refusing.contract}`);
  await expect(row(page, "withWira")).toBeInViewport();
  await expectLayout(page);

  // A press on a token runs it.
  await button(page, dropping.symbol!).click();
  await expect(panel(page).getByRole("heading", { level: 3 })).toContainText(dropping.symbol!);
  await expect.poll(() => signs(page)).toEqual(["drops_id", "tags_id"]);
  await button(page, keeping.symbol!).click();
  await expect.poll(() => signs(page)).toEqual(["tags_id", "tags_id"]);
  await expect(row(page, "withWira")).toContainText(en.try.way.token);
  expect(asked.at(0)).toBe(`${refusing.contract} 1042`);
  expect(asked.slice(-2)).toEqual([`${dropping.contract} 1042`, `${keeping.contract} 1042`]);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectLayout(page);
  log.expectClean();
});

test("a slow answer to an earlier token does not replace the newer one", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/try?*", async (route) => {
    const token = new URL(route.request().url()).searchParams.get("token")!;
    if (token === refusing.contract) await held;
    await route.fulfill({ json: answerOf(token) }).catch(() => undefined);
  });
  await page.goto("/");
  await press(page, en.try.button);
  await expect(panel(page)).toHaveAttribute("data-step", "working");
  await expect(panel(page).getByRole("button", { name: en.run.working })).toBeDisabled();
  await button(page, dropping.symbol!).click();
  await expect.poll(() => signs(page)).toEqual(["drops_id", "tags_id"]);
  const late = page.waitForResponse((response) => response.url().includes(refusing.contract));
  release();
  await late;
  expect(await signs(page)).toEqual(["drops_id", "tags_id"]);
  await expect(button(page, dropping.symbol!)).toHaveAttribute("aria-pressed", "true");
});

test("a failure says why, and can be tried again", async ({ page }) => {
  await page.route("**/api/try?*", (route) => route.fulfill({ status: 502, json: { schema: 1, error: "unreachable" } }));
  await page.goto("/");
  await press(page, en.try.button);
  await expect(panel(page).getByText(en.failure.unreachable)).toBeVisible();
  await expect(row(page, "today")).toHaveCount(0);
  await expectLayout(page);
  await page.unroute("**/api/try?*");
  await page.route("**/api/try?*", (route) => route.fulfill({ json: answerOf(refusing.contract) }));
  await panel(page).getByRole("button", { name: en.check.retry }).click();
  await expect(panel(page)).toHaveAttribute("data-step", "done");
});

test.describe("every token", () => {
  const rows = routes.tokens.map(({ contract, route }) => ({ token: contract, today: route === "direct", with_wira: route !== "none" }));
  const { direct, tokens, none } = routes.totals;
  const saved = [String(direct), String(tokens - none)];
  const live = (page: Page) => page.locator("[data-reach-step]");
  const counts = (page: Page) => live(page).locator("dt b").allTextContents();
  const run = (page: Page) => live(page).getByRole("button");
  const answerWith = (page: Page, lines: object[]) =>
    page.route("**/api/try/all", (route) => route.fulfill({ contentType: "application/x-ndjson", body: `${lines.map((line) => JSON.stringify(line)).join("\n")}\n` }));

  test("one press counts them again on mainnet", async ({ page }) => {
    const log = watch(page);
    // A token that names the customer in both ways stops doing so, and both counts have to follow.
    const changed = rows.map((row, i) => (i === rows.findIndex(({ today }) => today) ? { ...row, today: false, with_wira: false } : row));
    await answerWith(page, [...changed, { ended: "done", ledger: 66_289_928, seconds: 8.2, checked_at: "2026-12-31T18:00:00.000Z" }]);
    await page.goto("/");
    expect(await counts(page)).toEqual(saved);
    await expect(run(page)).toHaveText(en.reach.run.replace("{total}", String(tokens)));
    await expect(async () => {
      await run(page).click({ timeout: 1000 });
      await expect(live(page)).toHaveAttribute("data-reach-step", "done", { timeout: 1000 });
    }).toPass();
    // The counts are those of the answers, not the saved ones.
    expect(await counts(page)).toEqual([changed, changed].map((all, i) => String(all.filter((row) => (i === 0 ? row.today : row.with_wira)).length)));
    expect(await counts(page)).toEqual(saved.map((count) => String(Number(count) - 1)));
    await expect(live(page).getByRole("status")).toHaveText("Simulated at 18:00 UTC, ledger 66289928, in 8.2 s. Nothing was signed or sent.");
    await expectLayout(page);
    log.expectClean();
  });

  test("when a run stops, the saved result comes back", async ({ page }) => {
    await answerWith(page, [...rows.slice(0, 4), { ended: "failed" }]);
    await page.goto("/");
    await expect(async () => {
      await run(page).click({ timeout: 1000 });
      await expect(live(page)).toHaveAttribute("data-reach-step", "failed", { timeout: 1000 });
    }).toPass();
    expect(await counts(page)).toEqual(saved);
    await expect(live(page).getByRole("status")).toHaveText(en.reach.failed);
    await expect(run(page)).toBeEnabled();
  });
});
