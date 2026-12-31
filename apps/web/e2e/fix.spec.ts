import { expect, test } from "@playwright/test";
import { deployment, en, expectLayout, followMenu, watch, unfold } from "./helpers";

test("the menu leads to the guide for token teams, which shows the change and both results, down to 320 px", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  await followMenu(page, en.nav.fix);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.fix.title);
  const [before, after] = [page.locator("[data-sample=before]"), page.locator("[data-sample=after]")];
  await expect(before.getByText(en.verdict.rejects)).toHaveCount(2);
  await expect(after.getByText(en.verdict.tags_id)).toHaveCount(2);
  await expect(before.getByRole("link", { name: deployment.sample_token.contract })).toBeVisible();
  await expect(after.getByRole("link", { name: deployment.sample_muxed_token.contract })).toBeVisible();
  const hunks = page.locator("#change pre");
  await expect(hunks).toHaveCount(Object.keys(en.fix.hunk).length);
  await expect(hunks.locator("ins", { hasText: "to_muxed: MuxedAddress" })).toHaveCount(1);
  await expect(hunks.locator("del", { hasText: "to: Address" })).toHaveCount(1);
  await expectLayout(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectLayout(page);
  log.expectClean();
});

test("the row for token teams leads to the guide", async ({ page }) => {
  await page.goto("/#who");
  await unfold(page, '#who a[href="/fix"]');
  await page.getByRole("link", { name: en.who.tokenLink }).click();
  await expect(page).toHaveURL(/\/fix$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.fix.title);
});
