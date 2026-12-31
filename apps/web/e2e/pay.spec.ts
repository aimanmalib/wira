import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { answerAddress, encodeMuxed } from "@wira/core";
import { loadAddressSources } from "@wira/core/address-files";
import settings from "../../../wira.config.json" with { type: "json" };
import site from "../site.config.json" with { type: "json" };
import { deployment, en, expectLayout, routes, unfold, watch } from "./helpers";

const words = en.pay.wallet;
const fill = (text: string, values: Record<string, string> = {}) =>
  Object.entries({ wallet: settings.wallet.name, token: "WMOCK", network: words.networkName.testnet, name: site.name, ...values }).reduce((all, [key, value]) => all.replaceAll(`{${key}}`, value), text);
const customer = { to: deployment.deployer, id: "18446744073709551615" };
const sample = { token: deployment.sample_token.contract, ...customer };
const link = (query: object) => `/pay?${new URLSearchParams({ ...query })}`;
const wallet = (page: Page) => page.locator("[data-pay=wallet]");
const press = (page: Page, name: string) => wallet(page).getByRole("button", { name: fill(name), exact: true });
const says = (page: Page, text: string) => expect(wallet(page).locator("[data-wallet] [aria-live]")).toHaveText(text);

/** Answers the library of the wallet as the extension does. A type without an answer stays open. */
async function installWallet(page: Page, answers: Record<string, object>) {
  await page.addInitScript((given) => {
    window.addEventListener("message", ({ data }) => {
      if (data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST" || !given[data.type]) return;
      window.postMessage({ source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: data.messageId, ...given[data.type] }, window.location.origin);
    });
  }, answers);
}
const HERE = { REQUEST_CONNECTION_STATUS: { isConnected: true } };
const ALLOWED = { ...HERE, REQUEST_ACCESS: { publicKey: deployment.deployer } };
const on = (networkPassphrase: string) => ({ REQUEST_NETWORK_DETAILS: { networkDetails: { network: "X", networkName: "X", networkUrl: "https://x.example", networkPassphrase } } });

test("without a wallet the address, its code and the whole request are there", async ({ page }) => {
  const log = watch(page);
  await page.goto(link({ ...sample, amount: "1.5" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${en.pay.title} ${customer.id}`);
  const request = page.getByRole("region", { name: en.pay.who });
  for (const text of [customer.to, customer.id, "1.5 WMOCK", sample.token, en.pay.testnet, en.pay.compare]) await expect(request).toContainText(text);
  const sources = loadAddressSources(join(import.meta.dirname, "..", "..", ".."));
  const { address } = answerAddress(sources, { ...sample, network: "testnet" });
  await expect(page.locator("[data-pay=address] code")).toHaveText(address!);
  await expect(page.getByRole("img", { name: en.pay.qr })).toBeVisible();
  await expect(wallet(page).locator("[data-wallet=missing]")).toContainText(fill(words.missing));
  await expect(wallet(page).getByRole("button")).toHaveCount(0);
  await expect(wallet(page)).toContainText(deployment.sample_twin.contract);
  await expectLayout(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectLayout(page);
  log.expectClean();
});

test("a token that keeps the number is paid at its M address", async ({ page }) => {
  await page.goto(link({ ...sample, token: deployment.sample_muxed_token.contract }));
  await expect(page.locator("[data-pay=address] code")).toHaveText(encodeMuxed(customer.to, BigInt(customer.id)));
  await expect(wallet(page)).toContainText(fill(words.token));
  await expect(wallet(page)).not.toContainText(words.twinAt);
});

test("on mainnet there is no payment from the page, and no address where a contract is missing", async ({ page }) => {
  const [direct, ...missing] = site.picks as [string, ...string[]];
  await page.goto(link({ ...customer, token: direct }));
  await expect(page.locator("[data-pay=address] code")).toHaveText(encodeMuxed(customer.to, BigInt(customer.id)));
  await expect(wallet(page)).toHaveCount(0);
  for (const token of missing) {
    await page.goto(link({ ...customer, token }));
    await expect(page.locator("[data-pay=none]")).toContainText(fill(en.pay.none.notYet));
    await expect(wallet(page)).toHaveCount(0);
    const shown = (await page.locator("main").innerText()).replaceAll(token, "").replaceAll(/\s/g, " ");
    expect(shown).not.toMatch(/\bC[A-Z2-7]{55}\b/);
    await expect(page.getByRole("link", { name: en.pay.none.try })).toHaveAttribute("href", new RegExp(`token=${sample.token}&to=${customer.to}&id=${customer.id}`));
  }
  await page.goto(link({ ...customer, token: routes.tokens.find(({ route }) => route === "none")!.contract }));
  await expect(page.locator("[data-pay=none]")).toContainText("No way to pay an id worked");
});

test("a link that cannot be used says why, keeps what was typed, and gives no address", async ({ page }) => {
  for (const [change, failure, field] of [
    [{ to: "GABC" }, "invalid_to", "to"],
    [{ id: "18446744073709551616" }, "invalid_id", "id"],
    [{ token: "<b>x</b>" }, "invalid_token", "token"],
    [{ amount: "-1" }, "invalid_amount", "amount"],
  ] as const) {
    await page.goto(link({ ...sample, ...change }));
    await expect(page.getByRole("alert").filter({ hasText: en.pay.form.fix })).toContainText(en.pay.failure[failure]);
    await expect(page.locator(`input[name=${field}]`)).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(`input[name=${field}]`)).toHaveValue(Object.values(change)[0]!);
    await expect(page.locator("[data-pay]")).toHaveCount(0);
    await expectLayout(page);
  }
});

test("the form makes a link", async ({ page }) => {
  await page.goto("/pay");
  await page.getByLabel(en.pay.form.token).fill(sample.token);
  await page.getByLabel(en.pay.form.to).fill(sample.to);
  await page.getByLabel(en.pay.form.id).fill("7");
  await page.getByRole("button", { name: en.pay.form.submit }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${en.pay.title} 7`);
  await expect(page.locator("[data-pay=address]")).toBeVisible();
});

test("the whole payment is shown before the button, and a wrong amount stops there", async ({ page }) => {
  await installWallet(page, HERE);
  await page.goto(link(sample));
  await press(page, words.pay).click();
  await expect(wallet(page).getByRole("alert")).toHaveText(words.wrongAmount);
  await expect(wallet(page).getByRole("textbox")).toBeFocused();
  await wallet(page).getByRole("textbox").fill("2.25");
  await expect(page.getByTestId("review")).toHaveText(fill(`${words.review} ${customer.to} ${words.forId} ${customer.id}`, { amount: "2.25" }));
  await page.setViewportSize({ width: 320, height: 640 });
  await expectLayout(page);
});

test("the wallet on another network, a closed request and a wait that is stopped are each explained", async ({ context }) => {
  const open = async (answers: Record<string, object>) => {
    const tab = await context.newPage();
    await installWallet(tab, answers);
    await tab.goto(link({ ...sample, amount: "1.5" }));
    await press(tab, words.pay).click();
    return tab;
  };
  await says(await open({ ...ALLOWED, ...on(settings.networks.mainnet.passphrase) }), fill(words.failure.network));
  await says(await open({ ...HERE, REQUEST_ACCESS: { publicKey: "", apiError: { code: -4, message: "The user rejected this request." } } }), fill(words.failure.declined));
  const waiting = await open(HERE);
  await says(waiting, fill(words.step.connect));
  await expectLayout(waiting);
  await expect(press(waiting, words.pay)).toBeDisabled();
  await press(waiting, words.stop).click();
  await says(waiting, fill(words.failure.stopped));
  await expect(press(waiting, words.pay)).toBeEnabled();
});

test("a new account is offered test money before anything is signed", async ({ page }) => {
  await installWallet(page, { ...ALLOWED, ...on(settings.networks.testnet.passphrase) });
  const asked: string[] = [];
  await page.route(`${settings.networks.testnet.rpc[0]}/**`, async (route) => {
    const { id, method } = route.request().postDataJSON() as { id: number; method: string };
    asked.push(method);
    await route.fulfill({ json: { jsonrpc: "2.0", id, result: { entries: [], latestLedger: 1 } } });
  });
  await page.goto(link({ ...sample, amount: "1.5" }));
  await press(page, words.pay).click();
  await says(page, fill(words.failure.unfunded));
  expect(asked).toEqual(["getLedgerEntries"]);
  await expect(press(page, fill(words.top, { amount: site.pay.testAmount }))).toBeVisible();
  await expectLayout(page);
});

test("the panel gives the link of a customer that can be paid, and a test link for the others", async ({ page }) => {
  await page.goto("/");
  await unfold(page, "input[name=to]");
  await page.getByLabel(en.answer.to).fill(customer.to);
  await page.locator("#address").getByLabel(en.answer.id).fill("7");
  await page.getByRole("button", { name: en.answer.submit }).click();
  const answer = page.getByTestId("answer");
  await expect(answer.locator("code").last()).toHaveText(new RegExp(`^http://127\\.0\\.0\\.1:\\d+/pay\\?token=${site.picks[0]}&to=${customer.to}&id=7&network=mainnet$`));
  await expectLayout(page);
  await page.getByLabel(en.answer.token, { exact: true }).selectOption(site.picks[1]!);
  await answer.getByRole("link", { name: en.answer.twin.shown }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${en.pay.title} 7`);
  await expect(page.getByRole("region", { name: en.pay.who })).toContainText(customer.to);
});
