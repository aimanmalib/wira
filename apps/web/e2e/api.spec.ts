import { expect, test } from "@playwright/test";
import { atlas, en, expectLayout, watch } from "./helpers";

test("the menu leads to the API page, and from there back to the atlas, down to 320 px", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: en.nav.api, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.api.title);
  await expect(page.getByText(`/api/check?token=${atlas.sample.custom[0]}`)).toBeVisible();
  await expect(page.getByRole("region", { name: en.api.exampleLabel })).toContainText("export async function warningBeforeSend");
  await expect(page.locator("#verdicts dt")).toHaveCount(Object.keys(atlas.totals.w.verdicts).length);
  await expectLayout(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectLayout(page);
  await page.getByRole("navigation").getByRole("link", { name: en.nav.who }).click();
  await expect(page.getByRole("heading", { name: en.who.title })).toBeInViewport();
  log.expectClean();
});

test("a page on another origin can read the atlas and an error", async ({ page, baseURL }) => {
  const other = baseURL!.replace("127.0.0.1", "localhost");
  await page.goto(`${other}/api`);
  const read = await page.evaluate(async (api) => {
    const atlas = await fetch(`${api}/api/atlas.json`);
    const failure = await fetch(`${api}/api/check?token=SolvBTC`);
    return { schema: (await atlas.json()).schema, status: failure.status, failure: await failure.json() };
  }, baseURL!);
  expect(read).toEqual({ schema: atlas.schema, status: 400, failure: { schema: 2, error: "invalid_address" } });
  const closed = await page.evaluate((api) => fetch(`${api}/api/demo/router`, { method: "POST", body: "x" }).then(() => "read", () => "refused"), baseURL!);
  expect(closed).toBe("refused");
});
