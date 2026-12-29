import { expect, test, type Page } from "@playwright/test";
import { atlas, builds, demand, en, expectLayout, mentions, recordWith, watch } from "./helpers";

const NARROW = { width: 320, height: 640 };
const { totals, sample } = atlas;

/** Answers the check from a recorded measurement, so these tests need no Stellar RPC. */
async function answerWith(page: Page, status: number, body: object, headers: Record<string, string> = {}) {
  await page.route("**/api/check?*", (route) => route.fulfill({ status, json: body, headers }));
}

async function check(page: Page, token: string) {
  await page.getByLabel(en.check.label).fill(token);
  await page.getByRole("button", { name: en.check.submit }).click();
}

test("the first screen states the measured result and offers the check", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    `${totals.w.cannot_be_paid} of the ${totals.custom_tokens} custom tokens that moved`,
  );
  await expect(page.getByText(`${totals.w.confirmed_by_simulation} confirmed by simulation, ${totals.w.confirmed_by_spec} by`)).toBeInViewport();
  await expect(page.getByTestId("measured")).toContainText(String(atlas.ledger));
  await expect(page.getByRole("heading", { name: en.check.title })).toBeInViewport();
  await expectLayout(page);
  log.expectClean();
});

test("a row of the atlas opens to its evidence and the command that repeats it", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  await expect(page.getByTestId("passed-over").getByRole("listitem")).toHaveCount(sample.not_tokens.length);
  await expect(page.locator("#atlas li[data-contract]")).toHaveCount(sample.custom.length + sample.sac.length);
  const record = atlas.tokens.find(({ verdict }) => verdict.w === "rejects")!;
  const row = page.locator(`#atlas li[data-contract=${record.contract}]`);
  await expect(row.getByText(record.reproduce)).toBeHidden();
  await row.locator("summary").click();
  await expect(row.getByText(record.reproduce)).toBeVisible();
  await expect(row.getByText(record.dynamic.contract_dest!.muxed.error!).first()).toBeVisible();
  await expectLayout(page);
  log.expectClean();
});

test("the switch groups the same tokens by build, with the figures of the stats, down to 320 px", async ({ page }) => {
  const log = watch(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const token = page.locator("[data-view=token]");
  const build = page.locator("[data-view=build]");
  await expect(token).toBeVisible();
  await expect(build).toBeHidden();
  await page.getByText(en.builds.byBuild, { exact: true }).click();
  await expect(page.getByRole("radio", { name: en.builds.byBuild })).toBeChecked();
  await expect(token).toBeHidden();
  const rows = build.locator("li[data-build]");
  await expect(rows).toHaveCount(builds.length);
  await expect(build.locator("li[data-token]")).toHaveCount(sample.custom.length);
  for (const [i, { wasm_hash, transfers, tokens }] of builds.entries()) {
    await expect(rows.nth(i)).toHaveAttribute("data-build", wasm_hash!);
    await expect(rows.nth(i).locator("summary")).toContainText(transfers.toLocaleString("en-US"));
    await expect(rows.nth(i).locator("li[data-token]")).toHaveCount(tokens.length);
  }
  await rows.first().locator("summary").click();
  await expect(rows.first().getByText(builds[0]!.wasm_hash!)).toBeVisible();
  await page.evaluate(() => document.querySelectorAll("details").forEach((details) => (details.open = true)));
  await expectLayout(page);
  await page.getByRole("radio", { name: en.builds.byBuild }).press("ArrowLeft");
  await expect(token).toBeVisible();
  await expect(build).toBeHidden();
  log.expectClean();
});

test("the menu leads to who needs it, with a next step for each reader and the searches", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  await page.getByRole("link", { name: en.nav.who }).click();
  await expect(page.getByRole("heading", { name: en.who.title })).toBeInViewport();
  for (const reader of ["exchange", "wallet", "token", "vault"] as const) {
    const row = page.locator("#who li").filter({ has: page.getByRole("heading", { name: en.who[reader], exact: true }) });
    const href = await row.getByRole("link", { name: en.who[`${reader}Link`] }).getAttribute("href");
    if (href!.startsWith("#")) await expect(page.locator(href!)).toHaveCount(1);
    else expect(href).toMatch(/^(https:|\/api$)/);
  }
  for (const { url, total_count } of mentions.searches) {
    await expect(page.getByTestId("mentions").locator(`a[href="${url}"]`).locator("b")).toHaveText(total_count.toLocaleString("en-US"));
  }
  await expectLayout(page);
  log.expectClean();
});

test("the share of tagged transfers is drawn as wide as it is", async ({ page }) => {
  await page.goto("/");
  const rows = page.locator("#demand li");
  await expect(rows).toHaveCount(demand.assets.length);
  for (const [i, { code, tagged, transfers }] of demand.assets.entries()) {
    const text = `${tagged.toLocaleString("en-US")} of the last ${transfers.toLocaleString("en-US")} ${code} transfers`;
    await expect(rows.nth(i)).toContainText(text);
    const drawn = await rows.nth(i).locator("[data-meter]").evaluate((bar) => bar.firstElementChild!.getBoundingClientRect().width / bar.clientWidth);
    expect(drawn).toBeCloseTo(tagged / transfers, 2);
  }
});

test("a check shows both verdicts, the ledger and the evidence", async ({ page }) => {
  const log = watch(page);
  const record = recordWith("rejects");
  await answerWith(page, 200, { ...record, checked_at: "2026-12-28T20:00:00.000Z", cache: "miss" });
  await page.goto("/");
  await check(page, record.contract);
  const answer = page.locator(`[data-step=done] [data-contract=${record.contract}]`);
  await expect(answer.locator("[data-verdict-w]")).toHaveText(en.verdict.rejects);
  await expect(answer.locator("[data-verdict-m]")).toHaveText(en.verdict.rejects);
  await expect(answer.getByText(String(record.ledger)).first()).toBeVisible();
  await answer.getByText(en.check.evidence).click();
  await expect(answer.getByText(record.reproduce)).toBeVisible();
  await expectLayout(page);
  log.expectClean();
});

test("an example fills the field and the id that arrives is shown", async ({ page }) => {
  const record = recordWith("tags_id");
  await answerWith(page, 200, { ...record, checked_at: "2026-12-28T20:00:00.000Z", cache: "hit" });
  await page.goto("/");
  const example = page.locator("[data-step] button[type=button]").first();
  await example.click();
  await expect(page.getByLabel(en.check.label)).toHaveValue(/^C[A-Z2-7]{55}$/);
  await expect(page.locator("[data-verdict-w=tags_id]")).toHaveText(en.verdict.tags_id);
  await expect(page.locator("[data-step=done]")).toContainText("20:00 UTC");
  await page.getByText(en.check.evidence).click();
  await expect(page.locator("[data-step=done] mark").first()).toHaveText(atlas.probe.id);
});

test("wrong input is explained by the server and the field gets the focus", async ({ page }) => {
  await page.goto("/");
  const cases = [
    ["", en.failure.missing_token],
    ["SolvBTC", en.failure.invalid_address],
    [atlas.probe.account, en.failure.account_address],
  ] as const;
  for (const [token, message] of cases) {
    await check(page, token);
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByLabel(en.check.label)).toBeFocused();
    await expect(page.getByLabel(en.check.label)).toHaveAttribute("aria-invalid", "true");
  }
});

test("a link that carries a token starts its check", async ({ page }) => {
  const record = recordWith("drops_id");
  await answerWith(page, 200, { ...record, checked_at: "2026-12-28T20:00:00.000Z", cache: "miss" });
  await page.goto(`/?token=${record.contract}`);
  await expect(page.getByLabel(en.check.label)).toHaveValue(record.contract);
  await expect(page.locator("[data-verdict-w]")).toHaveText(en.verdict.drops_id);
});

test("a busy or silent service says what to do next", async ({ page }) => {
  await answerWith(page, 429, { error: "rate_limited" }, { "Retry-After": "12" });
  await page.goto("/");
  await check(page, atlas.probe.contract);
  await expect(page.getByText(en.failure.rate_limited.replace("{seconds}", "12"))).toBeVisible();

  await page.unroute("**/api/check?*");
  await answerWith(page, 502, { error: "unreachable" });
  await check(page, atlas.probe.contract);
  await expect(page.getByText(en.failure.unreachable)).toBeVisible();

  await page.unroute("**/api/check?*");
  await page.route("**/api/check?*", (route) => route.abort());
  await check(page, atlas.probe.contract);
  await expect(page.getByText(en.failure.offline)).toBeVisible();
});

test("nothing overflows at 320 px, with every row open and a result shown", async ({ page }) => {
  const record = recordWith("rejects");
  await answerWith(page, 200, { ...record, checked_at: "2026-12-28T20:00:00.000Z", cache: "miss" });
  await page.setViewportSize(NARROW);
  await page.goto("/");
  await expectLayout(page);
  await check(page, record.contract);
  await expect(page.locator("[data-step=done]")).toBeVisible();
  await page.evaluate(() => document.querySelectorAll("details").forEach((details) => (details.open = true)));
  await expectLayout(page);
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.notFound.title);
  await expectLayout(page);
});

test("the atlas is served as the file in the repository", async ({ request }) => {
  const response = await request.get("/api/atlas.json");
  expect(await response.json()).toEqual(atlas);
});
