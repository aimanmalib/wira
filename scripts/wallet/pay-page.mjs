/**
 * A payment link of the site, paid with the Varial wallet on testnet in a full Chromium.
 *
 * The account is new, so the page also gives it test money. Then the wallet signs a payment through the twin of the sample
 * token, and the page reads the customer number from the event.
 *
 *   npm run demo:pay-page -- --url <site> --out <folder>            one run; screenshots of the page go to the folder
 *   npm run demo:pay-page -- --url <site> --out <folder> --record   also saves the payment in fixtures/wallet and
 *                                                                   deployments/testnet-evidence
 *
 * The recovery phrase stays in the memory of this process. Nothing is captured before the import is over.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import HDWallet from "stellar-hd-wallet";
import { encodeMuxed, RpcPool } from "@wira/core";
import { twinEvent } from "@wira/core/twin-demo";
import { loadConfig, loadDeployment, saveEvidence } from "../../dist/scripts/testnet/files.js";
import { openWallet, unpackWallet } from "./browser.mjs";

const FIXTURE = "fixtures/wallet/varial-5.55.0.json";
const ID = "1042";
const AMOUNT = "1.5";
const AMOUNT_UNITS = "15000000";

const { values } = parseArgs({ options: { url: { type: "string" }, out: { type: "string" }, record: { type: "boolean" } } });
if (!values.url || !values.out) {
  console.error("Usage: npm run demo:pay-page -- --url <site> --out <folder> [--record]");
  process.exit(2);
}
mkdirSync(values.out, { recursive: true, mode: 0o700 });

const { wallet } = JSON.parse(readFileSync("wira.config.json", "utf8"));
const config = loadConfig();
const pool = new RpcPool(config.networks.testnet.rpc, config.rpc);
const deployment = loadDeployment();
const twin = deployment.sample_twin.contract;
const to = deployment.deployer;
const link = new URL(`/pay?${new URLSearchParams({ token: deployment.sample_token.contract, to, id: ID, amount: AMOUNT })}`, values.url);

const show = (label, value) => console.log(`  ${label.padEnd(12)} ${value}`);
let step = "download";
let shots = 0;

/** Runs `act`, which makes the wallet open a window, and presses `button` there. Returns what the window said. */
async function inWallet(context, act, button) {
  const opens = context.waitForEvent("page", { timeout: 60_000 });
  await act();
  const popup = await opens;
  const closed = popup.waitForEvent("close", { timeout: 60_000 });
  const press = popup.getByRole("button", { name: button }).last();
  // The wallet knew the account before friendbot paid it, so its first request comes with a warning about the fee.
  const warning = popup.getByRole("button", { name: "Got it" });
  try {
    await press.or(warning).last().waitFor({ timeout: 30_000 });
    if (await warning.isVisible()) await warning.click();
    await press.waitFor({ timeout: 10_000 });
  } catch {
    throw new Error(`the wallet shows: ${(await popup.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300)}`);
  }
  const text = (await popup.locator("body").innerText()).replace(/\s+/g, " ");
  await press.click();
  await closed;
  return text;
}

const folder = mkdtempSync(join(tmpdir(), "wira-wallet-"));
try {
  const extension = await unpackWallet(wallet.build, folder);
  const words = HDWallet.generateMnemonic({ entropyBits: 128 });
  const payer = HDWallet.fromMnemonic(words).getPublicKey(0);
  show("account", payer);
  const { context } = await openWallet(extension, words, (name) => (step = name));
  let tx;
  try {
    const page = await context.newPage();
    await page.setViewportSize({ width: 1280, height: 1000 });
    const capture = async (name) => page.screenshot({ path: join(values.out, `${++shots}-${name}.png`) });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const state = (name) => page.locator(`[data-wallet=${name}]`).waitFor({ timeout: 90_000 });

    step = "open the link";
    await page.goto(link.href);
    await state("ready");
    await capture("link");

    step = "connect";
    await inWallet(context, () => button("Pay with Varial").click(), /connect/i);
    await state("failed");
    show("new account", await page.locator("[data-wallet=failed] [aria-live]").innerText());

    step = "get test tokens";
    show("wallet", (await inWallet(context, () => button("Get 100 test WMOCK").click(), /confirm/i)).slice(0, 160));
    await state("ready");
    await capture("test-tokens");

    step = "add the twin";
    show("wallet", (await inWallet(context, () => button("Show the twin in Varial").click(), /confirm|add/i)).slice(0, 160));
    await state("ready");
    await capture("twin-added");

    step = "pay";
    show("wallet", (await inWallet(context, () => button("Pay with Varial").click(), /confirm/i)).slice(0, 240));
    await state("paid");
    await capture("paid");
    tx = (await page.locator("[data-wallet=paid] a").getAttribute("href")).split("/").at(-1);
  } catch (error) {
    await context.pages().at(-1)?.screenshot({ path: join(values.out, "stopped.png"), timeout: 5_000 }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }

  step = "read the event";
  const answer = await pool.call("getTransaction", (server) => server.getTransaction(tx));
  const event = twinEvent(answer, twin);
  if (answer.status !== "SUCCESS" || event?.id !== ID || event.amount !== AMOUNT_UNITS) throw new Error(`the event names ${JSON.stringify(event)}`);
  show("paid", `${tx}, customer ${event.id}`);

  if (values.record) {
    step = "record";
    const raw = await pool.call("getTransaction", (server) => server._getTransaction(tx));
    saveEvidence(tx, raw);
    const run = JSON.parse(readFileSync(FIXTURE, "utf8"));
    run.page = {
      recorded_at: new Date(Number(raw.createdAt) * 1000).toISOString(),
      payer,
      contract: twin,
      to: encodeMuxed(to, BigInt(ID)),
      id: event.id,
      amount: event.amount,
      tx,
      ledger: answer.ledger,
    };
    writeFileSync(FIXTURE, `${JSON.stringify(run, null, 2)}\n`);
    console.log(`Recorded in ${FIXTURE}.`);
  }
} catch (error) {
  console.error(`Failed at "${step}"${step === "import" ? "" : `: ${String(error?.message).split("\n")[0]}`}`);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
