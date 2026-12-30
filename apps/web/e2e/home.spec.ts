import { expect, test, type Page } from "@playwright/test";
import { atlas, builds, demand, en, expectLayout, followMenu, mentions, recordWith, watch } from "./helpers";
import site from "../site.config.json" with { type: "json" };

const NARROW = { width: 320, height: 640 };
const { totals, sample } = atlas;
const featured = atlas.tokens.find(({ contract }) => contract === site.featured)!;

/** Answers the check from a recorded measurement, so these tests need no Stellar RPC. */
async function answerWith(page: Page, status: number, body: object, headers: Record<string, string> = {}) {
  await page.route("**/api/check?*", (route) => route.fulfill({ status, json: body, headers }));
}

async function check(page: Page, token: string) {
  await page.getByLabel(en.check.label).fill(token);
  await page.getByRole("button", { name: en.check.submit }).click();
}

test("the first screen shows the census and a payment that fails, before anything is pressed", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  const { verdicts, cannot_be_paid } = totals.w;
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toContainText(`${verdicts.tags_id} of the ${totals.custom_tokens} custom tokens`);
  await expect(title).toBeInViewport({ ratio: 1 });
  for (const [outcome, count] of [["tags", verdicts.tags_id], ["refuses", cannot_be_paid], ["drops", verdicts.drops_id]] as const) {
    const row = page.locator(`[data-outcome=${outcome}]`);
    await expect(row.locator("b")).toHaveText(String(count));
    await expect(row.locator("svg")).toHaveCount(count);
    await expect(row).toBeInViewport({ ratio: 1 });
  }
  const { ledger, dynamic } = featured;
  const { control, muxed } = dynamic.contract_dest!;
  expect([control.ok, muxed.ok]).toEqual([true, false]);
  const panel = page.locator("[data-step=idle]");
  await expect(panel.getByRole("heading", { level: 2 })).toContainText(featured.symbol!);
  for (const text of [en.check.plain, en.check.succeeds, en.check.muxed, muxed.error!, `ledger ${ledger},`, en.check.promise]) {
    await expect(panel.getByText(text).first()).toBeInViewport({ ratio: 1 });
  }
  await expect(panel.getByRole("button", { name: en.check.again })).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("measured")).toContainText(String(atlas.ledger));
  await expectLayout(page);
  log.expectClean();
});

test("Measure again now asks for the token on show, and a failure keeps the result", async ({ page }) => {
  await answerWith(page, 502, { error: "unreachable" });
  await page.goto("/");
  const again = page.getByRole("button", { name: en.check.again });
  await again.click();
  await expect(page.getByText(en.failure.unreachable)).toBeVisible();
  await expect(page.locator(`[data-step=failed][data-contract=${featured.contract}]`)).toBeVisible();
  await page.unroute("**/api/check?*");

  const measured = { ...featured, ledger: featured.ledger + 1, checked_at: "2026-12-28T20:00:00.000Z", cache: "miss" };
  await answerWith(page, 200, measured);
  const asked = page.waitForRequest("**/api/check?*");
  await again.click();
  expect(new URL((await asked).url()).searchParams.get("token")).toBe(featured.contract);
  await expect(page.locator("[data-step=done]")).toContainText(en.check.fresh.replace("{ledger}", String(measured.ledger)));
  await expect(page.getByLabel(en.check.label)).toHaveValue("");
});

test("the menu opens the atlas by build, and by token again", async ({ page }) => {
  const log = watch(page);
  await page.goto("/api");
  await followMenu(page, en.nav.builds);
  await expect(page.locator("[data-view=build]")).toBeVisible();
  await expect(page.getByRole("radio", { name: en.builds.byBuild })).toBeChecked();
  await followMenu(page, en.nav.atlas);
  await expect(page.locator("[data-view=token]")).toBeVisible();
  await page.locator("label").filter({ hasText: en.builds.byBuild }).click();
  await followMenu(page, en.nav.atlas);
  await expect(page.locator("[data-view=token]")).toBeVisible();
  log.expectClean();
});

test("the phone menu fits at 320 px, opened after a scroll, and closes on Escape", async ({ page }) => {
  await page.setViewportSize(NARROW);
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, 40));
  const button = page.locator("header summary");
  await button.click();
  const links = page.locator("header details").getByRole("link");
  await expect(links).toHaveText([en.nav.atlas, en.nav.builds, en.nav.who, en.nav.fix, en.nav.api, en.nav.limits, en.nav.source]);
  await expectLayout(page);
  await links.first().press("Escape");
  await expect(links.first()).toBeHidden();
  await expect(button).toBeFocused();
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
  await page.locator("label").filter({ hasText: en.builds.byBuild }).click();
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
  await followMenu(page, en.nav.who);
  await expect(page.getByRole("heading", { name: en.who.title })).toBeInViewport();
  for (const reader of ["exchange", "wallet", "token", "vault"] as const) {
    const row = page.locator("#who li").filter({ has: page.getByRole("heading", { name: en.who[reader], exact: true }) });
    const href = await row.getByRole("link", { name: en.who[`${reader}Link`] }).getAttribute("href");
    if (href!.startsWith("#")) await expect(page.locator(href!)).toHaveCount(1);
    else expect(href).toMatch(/^\/(api|fix)$/);
  }
  for (const rule of ["offered", "blocked"] as const) {
    const row = page.getByTestId("wallet").locator(`[data-rule=${rule}]`);
    await expect(row.locator("svg")).toHaveCount(Number(await row.locator("b").textContent()));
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
  const answer = page.locator(`[data-step=done][data-contract=${record.contract}]`);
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
  const example = page.locator("[data-step] form button[type=button]").first();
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

test("a running check counts the seconds, and a failed one keeps the result and can be tried once more", async ({ page }) => {
  const answers: (() => void)[] = [];
  const record = recordWith("tags_id");
  let calls = 0;
  await page.route("**/api/check?*", async (route) => {
    calls += 1;
    if (calls > 1) return route.fulfill({ status: 200, json: { ...record, checked_at: "2026-12-28T20:00:00.000Z", cache: "miss" } });
    await new Promise<void>((done) => answers.push(done));
    return route.fulfill({ status: 502, json: { error: "timeout" } });
  });
  await page.goto("/");
  await check(page, record.contract);
  await expect(page.getByText(en.check.workingNote)).toBeVisible();
  await expect(page.getByTestId("elapsed")).toHaveText(en.check.elapsed.replace("{seconds}", "1"));
  answers.forEach((answer) => answer());
  await expect(page.getByText(en.failure.timeout)).toBeVisible();
  await expect(page.getByText(en.check.kept.replace("{symbol}", featured.symbol!))).toBeVisible();
  await expect(page.locator(`[data-contract=${featured.contract}][data-step=failed]`)).toBeVisible();
  await expectLayout(page);
  await page.getByRole("button", { name: en.check.retry }).click();
  await expect(page.locator(`[data-step=done][data-contract=${record.contract}]`)).toBeVisible();
});

test("a check that is limited can be tried again after the wait, and a wrong address cannot", async ({ page }) => {
  await answerWith(page, 429, { error: "rate_limited" }, { "Retry-After": "2" });
  await page.goto("/");
  await check(page, atlas.probe.contract);
  const retry = page.getByRole("button", { name: en.check.retry });
  await expect(retry).toBeDisabled();
  await expect(retry).toBeEnabled();
  await page.unroute("**/api/check?*");
  await answerWith(page, 400, { error: "invalid_address" });
  await check(page, "SolvBTC");
  await expect(page.getByText(en.failure.invalid_address)).toBeVisible();
  await expect(retry).toHaveCount(0);
});

test("a result without a payment says so", async ({ page }) => {
  const record = recordWith("rejects");
  const dynamic = { ...record.dynamic, holder: null, contract_dest: null, account_dest: null };
  await answerWith(page, 200, { ...record, dynamic, checked_at: "2026-12-28T20:00:00.000Z", cache: "miss" });
  await page.goto("/");
  await check(page, record.contract);
  const panel = page.locator("[data-step=done]");
  await expect(panel.getByText(en.check.none)).toBeVisible();
  await expect(panel.getByText(en.evidence.notSimulated).first()).toBeVisible();
});
