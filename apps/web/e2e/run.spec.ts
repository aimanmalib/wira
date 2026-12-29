import { expect, test, type Page } from "@playwright/test";
import { deployment, en, expectLayout, stubRun, watch } from "./helpers";

const { demo } = deployment;
const AMOUNT = "250000000";
/** Longest values each field can have. */
const LIVE = [
  { step: "funded", payer: demo.payer, to: demo.to, id: "18446744073709551615", amount: AMOUNT, tx: demo.mint_tx, ledger: 7 },
  { step: "refused", error: "Error(WasmVm, InvalidAction)", ledger: 9_999_999 },
  { step: "routed", tx: "ab".repeat(32) },
  { step: "event", id: "18446744073709551615", amount: AMOUNT, tx: "ab".repeat(32) },
];

const section = (page: Page) => page.locator("#run");
const states = (page: Page) => section(page).locator("[data-run-step]").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-state")));
const press = (page: Page) => section(page).getByRole("button", { name: en.run.button }).click();

test("the button runs four steps, and each shows as soon as it is done", async ({ page }) => {
  const log = watch(page);
  const run = await stubRun(page);
  await page.goto("/");
  await expect(section(page).getByText(en.run.label)).toBeVisible();
  await expect(section(page).getByText(en.run.time)).toBeVisible();
  await press(page);
  await expect(section(page).getByRole("button")).toBeDisabled();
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
  const run = await stubRun(page);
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
  const run = await stubRun(page);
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

test("the server takes no input for the run", async ({ request }) => {
  const response = await request.post("/api/demo/router", { data: { token: deployment.sample_token.contract } });
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: "unexpected_input" });
});
