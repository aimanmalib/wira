import { expect, test, type Page } from "@playwright/test";
import site from "../site.config.json" with { type: "json" };
import { deployment, en, expectLayout, stubRun, unfold, watch } from "./helpers";

const { demo, deposit_demo: saved } = deployment;
const AMOUNT = "250000000";
const LARGEST = "18446744073709551615";
/** Longest values each field can have. */
const LIVE = [
  { step: "funded", payer: demo.payer, to: demo.to, id: "18446744073709551615", amount: AMOUNT, tx: demo.mint_tx, ledger: 7 },
  { step: "refused", error: "Error(WasmVm, InvalidAction)", ledger: 9_999_999 },
  { step: "routed", tx: "ab".repeat(32) },
  { step: "event", id: "18446744073709551615", amount: AMOUNT, tx: "ab".repeat(32) },
];

const section = (page: Page) => page.locator("#run-router");
const states = (page: Page) => section(page).locator("[data-run-step]").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-state")));
const press = async (page: Page) => {
  await unfold(page, "#run-router button");
  await section(page).getByRole("button", { name: en.run.router.button }).click();
};

test("the button runs four steps, and each shows as soon as it is done", async ({ page }) => {
  const log = watch(page);
  const run = await stubRun(page, "/api/demo/router");
  await page.goto("/");
  await unfold(page, "#run-router button");
  await expect(section(page).getByText(en.run.router.label)).toBeVisible();
  await expect(section(page).getByText(en.run.router.time)).toBeVisible();
  await press(page);
  await expect(section(page).getByRole("button", { name: en.run.working })).toBeDisabled();
  await run.send({ step: "waiting", ahead: 2 });
  await expect(section(page).getByRole("status")).toHaveText(en.run.waiting.replace("{ahead}", "2"));
  await run.send({ step: "started" });
  await expect.poll(() => states(page)).toEqual(["active", "pending", "pending", "pending"]);
  for (const [i, line] of LIVE.entries()) {
    await run.send(line);
    await expect.poll(async () => (await states(page)).filter((state) => state === "done").length).toBe(i + 1);
  }
  await run.end();
  await expect(section(page)).toHaveAttribute("data-phase", "done");
  await expect(section(page).getByText("Error(WasmVm, InvalidAction)")).toBeVisible();
  await expect(section(page).getByRole("link")).toHaveAttribute("href", `https://stellar.expert/explorer/testnet/tx/${LIVE[2]!.tx}`);
  await expect(section(page).locator("[data-run-step=event] mark")).toHaveText("18446744073709551615");
  await expect(section(page).getByText("Recorded run")).toHaveCount(0);
  await expect(section(page).getByRole("button", { name: en.run.again })).toBeEnabled();
  await expectLayout(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectLayout(page);
  log.expectClean();
});

test("when testnet does not answer, the recorded run takes the place of the live steps", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const run = await stubRun(page, "/api/demo/router");
  await page.goto("/");
  await press(page);
  await run.send({ step: "started" });
  await run.send(LIVE[0]!);
  await run.send({ step: "stopped", reason: "unreachable" });
  await expect(section(page).getByText(en.run.recorded.replace("{date}", demo.recorded_at.slice(0, 10)))).toBeVisible();
  await expect(section(page).getByRole("status")).toHaveText(en.run.unreachable);
  await expect(section(page).locator("[data-run-step=event] mark")).toHaveText(demo.id);
  await expect(section(page).getByRole("link")).toHaveAttribute("href", new RegExp(`${demo.router_pay_tx}$`));
  await expectLayout(page);
});

test("an answer that breaks off, or none, also ends in the recorded run", async ({ page }) => {
  const run = await stubRun(page, "/api/demo/router");
  await page.goto("/");
  await press(page);
  await run.send(LIVE[0]!);
  await run.end();
  await expect(section(page).getByRole("status")).toHaveText(en.run.offline);
  await expect(section(page)).toHaveAttribute("data-phase", "recorded");
});

test("a used-up limit says when the next run is possible, and shows no steps as done", async ({ page }) => {
  await page.route("**/api/demo/router", (route) =>
    route.fulfill({ status: 429, json: { error: "visitor_limit" }, headers: { "Retry-After": "600" } }),
  );
  await page.goto("/");
  await press(page);
  await expect(section(page).getByRole("status")).toHaveText(/^You have used your runs for this hour\. .* at \d?\d:\d\d/);
  expect(await states(page)).toEqual(["pending", "pending", "pending", "pending"]);
});

test("the server takes no input for a run but the customer number", async ({ request }) => {
  for (const [path, data, error] of [
    ["router", { token: deployment.sample_token.contract }, "unexpected_input"], ["router?id=7", undefined, "unexpected_input"],
    ["deposit", { token: deployment.sample_token.contract }, "unexpected_input"], ["deposit?id=7&to=G", undefined, "unexpected_input"],
    ["deposit?id=18446744073709551616", undefined, "invalid_id"], ["deposit?id=-1", undefined, "invalid_id"], ["deposit?id=", undefined, "invalid_id"],
  ] as const) {
    const response = await request.post(`/api/demo/${path}`, { data });
    expect([path, response.status(), await response.json()]).toEqual([path, 400, { error }]);
  }
});

const DEPOSIT = [
  { step: "funded", payer: saved.payer, sweeper: saved.sweeper, to: saved.to, id: LARGEST, amount: "500000000", tx: saved.mint_tx, ledger: 7 },
  { step: "refused", error: "Error(WasmVm, InvalidAction)", ledger: 9_999_999 },
  { step: "address", deposit: saved.deposit },
  ...[1, 2].flatMap((round) => [
    { step: "paid", round, amount: AMOUNT, tx: `${round}a`.repeat(32), ledger: 8 },
    { step: "credited", round, id: LARGEST, amount: AMOUNT, tx: `${round}b`.repeat(32), ledger: 9, fee: "6994" },
  ]),
];
const deposit = (page: Page) => page.locator("#run");
const number = (page: Page) => deposit(page).getByLabel(en.book.number);
const pay = (page: Page) => deposit(page).getByRole("button", { name: en.book.pay }).click();
const named = (page: Page) => deposit(page).locator("[data-entry=own] mark");

test("the first screen shows a payment without a name, one with the number of the visitor, and the button", async ({ page }) => {
  const log = watch(page);
  if (page.viewportSize()!.width < 768) await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const parts = [page.getByRole("heading", { level: 1 }), deposit(page).locator("[data-entry=shared]"), named(page), number(page), deposit(page).getByRole("button", { name: en.book.pay })];
  await expect(parts[0]!).toHaveText(en.hero.title);
  for (const part of parts) await expect(part).toBeInViewport({ ratio: 1 });
  await expect(named(page)).toHaveText(site.customer);
  await number(page).fill("7");
  await expect(named(page)).toHaveText("7");
  await expectLayout(page);
  log.expectClean();
});

test("a number that is not one is explained, and nothing is sent", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => request.url().includes("/api/demo/") && asked.push(request.url()));
  await page.goto("/");
  for (const typed of ["", "abc", "-1", "18446744073709551616"]) {
    await number(page).fill(typed);
    await pay(page);
    await expect(deposit(page).getByRole("status")).toHaveText(en.answer.failure.invalid_id);
    await expect(number(page)).toHaveAttribute("aria-invalid", "true");
    await expect(named(page)).toHaveText("?");
  }
  expect(asked).toEqual([]);
});

test("the deposit run shows the address, two payments and the customer in both events", async ({ page }) => {
  const log = watch(page);
  const run = await stubRun(page, `/api/demo/deposit?id=${2n ** 64n - 1n}`);
  await page.goto("/");
  await number(page).fill(LARGEST);
  await pay(page);
  await run.send({ step: "started" });
  await expect(number(page)).toBeDisabled();
  await deposit(page).getByText(en.book.steps).click();
  for (const [i, line] of DEPOSIT.entries()) {
    await run.send(line);
    await expect(deposit(page).locator("[data-state=done]")).toHaveCount(i + 1);
  }
  await run.end();
  await expect(deposit(page)).toHaveAttribute("data-phase", "done");
  await expect(deposit(page).getByRole("status")).toHaveText(en.run.deposit.done);
  await expect(deposit(page).getByText(saved.deposit)).toBeVisible();
  await expect(named(page)).toHaveText([LARGEST, LARGEST]);
  await expect(deposit(page).locator("[data-entry=own] p:first-child")).toHaveText([en.book.own, en.book.ownAgain]);
  await expect(deposit(page).locator("[data-entry=own] a").first()).toHaveAttribute("href", /\/testnet\/tx\/(1b){32}$/);
  for (const round of [1, 2]) {
    await expect(deposit(page).locator(`[data-run-step=paid${round}] a`)).toHaveAttribute("href", new RegExp(`/testnet/tx/(${round}a){32}$`));
    const credited = deposit(page).locator(`[data-run-step=credited${round}]`);
    await expect(credited.locator("a")).toHaveAttribute("href", new RegExp(`/testnet/tx/(${round}b){32}$`));
    await expect(credited.locator("mark")).toHaveText("18446744073709551615");
    await expect(credited).toContainText("0.0006994 XLM");
  }
  await expectLayout(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectLayout(page);
  log.expectClean();
});

test("a deposit run that stops shows the recorded one, with the day of each part", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const run = await stubRun(page, `/api/demo/deposit?id=7`);
  await page.goto("/");
  await number(page).fill("7");
  await pay(page);
  await run.send({ step: "started" });
  await run.send(DEPOSIT[0]!);
  await run.send({ step: "stopped", reason: "timeout" });
  await expect(deposit(page).getByText(en.run.recorded.replace("{date}", saved.recorded_at.slice(0, 10)))).toBeVisible();
  await expect(deposit(page).locator("[data-run-step=refused]")).toContainText(`on ${demo.recorded_at.slice(0, 10)}`);
  await expect(deposit(page).locator("[data-run-step=credited2] a")).toHaveAttribute("href", new RegExp(`${saved.payments[1]!.sweep_tx}$`));
  // The book shows the number of the event, not the one that was typed.
  await expect(named(page)).toHaveText([saved.id, saved.id]);
  await expectLayout(page);
});
