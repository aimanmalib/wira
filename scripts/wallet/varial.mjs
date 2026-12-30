/**
 * What the send screen of the Varial wallet does with a customer number, on testnet, driven in a full Chromium.
 *
 * It sends the sample token to an M address, the twin of that token to the same address and to an account with a memo,
 * and the sample token to the deposit address of a customer. Then another account sweeps that deposit address.
 *
 *   npm run demo:wallet -- --out <folder>           one run; screenshots go to the folder
 *   npm run demo:wallet -- --out <folder> --record  also saves the run in fixtures/wallet and deployments/testnet-evidence
 *
 * The wallet is the build from its GitHub release, checked against the hash in `wira.config.json`. Each run makes a new
 * account. Its recovery phrase stays in the memory of this process: until the import is over nothing is captured, and an
 * error there prints the name of the step only.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { Address, Keypair, nativeToScVal, scValToNative } from "@stellar/stellar-sdk/base";
import HDWallet from "stellar-hd-wallet";
import { depositAddress, encodeMuxed, RpcPool } from "@wira/core";
import { creditedEvent } from "@wira/core/deposit-demo";
import { TestnetClient } from "../../packages/core/dist/testnet-client.js";
import { loadConfig, loadDeployment, saveEvidence } from "../../dist/scripts/testnet/files.js";

const FIXTURE = "fixtures/wallet/varial-5.55.0.json";
const SYMBOL = "WMOCK";
const AMOUNT = "1.5";
const AMOUNT_UNITS = 15_000_000n;
const MINTED = 1_000_000_000n;
/** The customer number that each payment is for. */
const ID = "1042";
const FAILED = "Failed to fetch your transaction details";

const { values } = parseArgs({ options: { out: { type: "string" }, record: { type: "boolean" } } });
if (!values.out) {
  console.error("Usage: npm run demo:wallet -- --out <folder> [--record]");
  process.exit(2);
}
const out = values.out;
mkdirSync(out, { recursive: true, mode: 0o700 });

const { wallet } = JSON.parse(readFileSync("wira.config.json", "utf8"));
const config = loadConfig();
const { passphrase, rpc } = config.networks.testnet;
const pool = new RpcPool(rpc, config.rpc);
const deployment = loadDeployment();
const token = deployment.sample_token.contract;
const twin = deployment.sample_twin.contract;
const factory = deployment.deposit_factory.contract;
const receiver = deployment.deployer;
const customer = encodeMuxed(receiver, BigInt(ID));
const deposit = depositAddress(passphrase, factory, receiver, BigInt(ID));

const show = (label, value) => console.log(`  ${label.padEnd(12)} ${value}`);
let step = "download";
let shots = 0;

/** The unpacked release, or an error when it is not the build that was named. */
async function unpackWallet(folder) {
  const answer = await fetch(wallet.build.url, { signal: AbortSignal.timeout(120_000) });
  if (!answer.ok) throw new Error(`the release answered ${answer.status}`);
  const zip = Buffer.from(await answer.arrayBuffer());
  const sha256 = createHash("sha256").update(zip).digest("hex");
  if (sha256 !== wallet.build.sha256) throw new Error(`the build has the hash ${sha256}`);
  writeFileSync(join(folder, "wallet.zip"), zip);
  const extension = join(folder, "extension");
  execFileSync("unzip", ["-q", join(folder, "wallet.zip"), "-d", extension]);
  return extension;
}

/** A browser with the wallet on testnet. The first capture is after the import. */
async function openWallet(extension, words) {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    colorScheme: "light",
    viewport: { width: 400, height: 640 },
    deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  try {
    context.setDefaultTimeout(30_000);
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const home = `chrome-extension://${worker.url().split("/")[2]}/index.html`;
    const page = await context.newPage();

    step = "import";
    const password = `Aa1-${randomBytes(12).toString("hex")}`;
    await page.goto(home);
    await page.getByText("Import wallet").click();
    await page.locator("#new-password-input").fill(password);
    await page.locator("#confirm-password-input").fill(password);
    await page.locator("#termsOfUse-input").check({ force: true });
    await page.getByText("Confirm").click();
    for (const [i, word] of words.split(" ").entries()) await page.locator(`#MnemonicPhrase-${i + 1}`).fill(word);
    await page.getByRole("button", { name: "Import" }).click();
    await page.getByText("You’re all set!").waitFor();
    context.setDefaultTimeout(15_000);

    step = "choose testnet";
    await page.goto(`${home}#/`);
    await page.getByTestId("account-chip").click();
    await page.getByTestId("account-sheet-settings").click();
    await page.getByTestId("settings-network-link").click();
    await page.getByTestId("network-settings-select").selectOption("Test Net");
    await page.getByTestId("BackButton").click();
    await page.getByTestId("settings-network-link").waitFor();
    await page.getByTestId("BackButton").click();
    await page.getByTestId("account-view").waitFor();

    return { context, page, home };
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function capture(page, name) {
  await page.screenshot({ path: join(out, `${String(++shots).padStart(2, "0")}-${name}.png`) });
}

async function addToken({ page, home }, name, contract) {
  step = `${name}: add the token`;
  await page.goto(`${home}#/`);
  await page.getByTestId("add-token-btn").click();
  await page.getByTestId("search-asset-input").fill(contract);
  await page.getByTestId("ManageAssetRowButton").first().click();
  await page.getByTestId("ToggleToken__asset-add-remove").waitFor();
  await page.waitForTimeout(500);
  await capture(page, `${name}-add`);
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.getByTestId("ToggleToken__asset-add-remove").waitFor({ state: "hidden" });
}

/** The send screen of one token, with a destination and an amount. */
async function prepare({ page, home }, name, contract, to) {
  step = `${name}: balance`;
  await page.goto(`${home}#/`);
  const price = page.getByTestId(`asset-price-delta-${SYMBOL}:${contract}`);
  await page.getByTestId("account-assets-item").filter({ has: price }).click();
  await page.getByTestId("asset-detail-send-button").click();
  step = `${name}: destination`;
  await page.getByTestId("send-to-input").fill(to);
  await page.getByText("Continue").click();
  step = `${name}: amount`;
  await page.getByTestId("send-amount-amount-input").fill(AMOUNT);
}

/** The wallet asks its server to simulate the transfer. This is that request with the amount that was typed, and the answer. */
async function simulation({ context }) {
  const answer = await context.waitForEvent("response", {
    predicate: (response) =>
      response.url().endsWith("/simulate-token-transfer") &&
      String(response.request().postDataJSON()?.params?.amount) === String(AMOUNT_UNITS),
  });
  const { params } = answer.request().postDataJSON();
  return { asked_to: params.destination, status: answer.status(), answer: answer.ok() ? null : (await answer.json()).message };
}

/**
 * As soon as there is a destination, the wallet asks for the fee with an amount of 0, and both contracts refuse 0. Its send
 * settings ask again with the amount that was typed. Saving a memo does that too.
 */
async function askAgain({ page }) {
  await page.getByText(FAILED).waitFor();
  await page.getByTestId("send-amount-btn-fee").click();
}

/** The twin, which the wallet accepts for this destination and its server does not. Nothing is signed. */
async function sendTwin(opened, name, to, memo) {
  const { page } = opened;
  await prepare(opened, name, twin, to);
  const asked = simulation(opened);
  if (memo) {
    await page.getByTestId("send-amount-btn-memo").click();
    await page.getByTestId("edit-memo-input").fill(memo);
    await page.getByTestId("edit-memo-input").press("Enter");
  } else {
    await askAgain(opened);
  }
  const { asked_to, status, answer } = await asked;
  if (status === 200) throw new Error("the server of the wallet prepared the payment, which it did not do before");
  if (!memo) await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByText(FAILED).waitFor();
  await page.waitForTimeout(800);
  await capture(page, `${name}-refused`);
  if (await page.getByTestId("send-amount-btn-continue").isEnabled()) throw new Error("the wallet would send it");
  show(name, answer);
  return { to, ...(memo && { memo }), id: ID, asked_to, shown: FAILED, answer };
}

/** The token itself to the deposit address of the customer, signed and sent by the wallet. */
async function payDeposit(opened, payer) {
  const { page } = opened;
  await prepare(opened, "deposit", token, deposit);
  await askAgain(opened);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByTestId("send-amount-fee-display").filter({ hasText: /[0-9] XLM/ }).waitFor();
  await page.waitForTimeout(800);
  await capture(page, "deposit-amount");
  const before = await latestHash(payer);
  await page.getByTestId("send-amount-btn-continue").click();
  step = "deposit: review";
  const submit = page.getByTestId("SubmitAction");
  await submit.waitFor();
  await page.waitForTimeout(800);
  await capture(page, "deposit-review");
  step = "deposit: sign and send";
  await submit.click();
  let tx = before;
  for (let tries = 0; tx === before && tries < 45; tries++) {
    await page.waitForTimeout(1000);
    tx = await latestHash(payer);
  }
  if (tx === before) throw new Error("no transaction of this account reached the network");
  await page.getByText("Sent!").waitFor();
  await page.waitForTimeout(800);
  await capture(page, "deposit-sent");
  const answer = await pool.call("getTransaction", (server) => server.getTransaction(tx));
  if (answer.status !== "SUCCESS") throw new Error(`transaction ${tx}: ${answer.status}`);
  show("deposit", tx);
  return { tx, ledger: answer.ledger };
}

const sweep = (client) => client.call(factory, "sweep", new Address(token).toScVal(), new Address(customer).toScVal());

async function latestHash(account) {
  const url = `https://horizon-testnet.stellar.org/accounts/${account}/transactions?order=desc&limit=1`;
  const answer = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!answer.ok) throw new Error(`Horizon answered ${answer.status}`);
  return (await answer.json())._embedded.records[0]?.hash;
}

const folder = mkdtempSync(join(tmpdir(), "wira-wallet-"));
try {
  const extension = await unpackWallet(folder);
  const { version } = JSON.parse(readFileSync(join(extension, "manifest.json"), "utf8"));
  show("wallet", `${wallet.name} ${version}`);

  step = "fund the account";
  const words = HDWallet.generateMnemonic({ entropyBits: 128 });
  const payer = HDWallet.fromMnemonic(words).getPublicKey(0);
  await pool.call("friendbot", (server) => server.fundAddress(payer));
  const minter = new TestnetClient(pool, passphrase, Keypair.random());
  await minter.fund();
  await minter.call(token, "mint", new Address(payer).toScVal(), nativeToScVal(MINTED, { type: "i128" }));
  show("account", payer);
  // An earlier run that stopped halfway can have left money there, and the event would then name both amounts.
  if (scValToNative(await minter.read(token, "balance", new Address(deposit).toScVal())) > 0n) await sweep(minter);

  const opened = await openWallet(extension, words);
  let refused, muxed, memo, paid;
  try {
    await addToken(opened, "token", token);
    await prepare(opened, "token", token, customer);
    const banner = opened.page.getByTestId("send-amount-muxed-banner");
    const text = (await banner.innerText()).split("\n").at(-1).trim();
    await opened.page.waitForTimeout(800);
    await capture(opened.page, "token-refused");
    if (await opened.page.getByTestId("send-amount-btn-continue").isEnabled()) throw new Error("the wallet would send the token itself");
    refused = { contract: token, to: customer, text };
    show("token", text);
    paid = await payDeposit(opened, payer);
    await addToken(opened, "twin", twin);
    muxed = await sendTwin(opened, "twin-muxed", customer);
    memo = await sendTwin(opened, "twin-memo", receiver, ID);
  } finally {
    await opened.context.close();
  }
  for (const { asked_to } of [muxed, memo]) if (asked_to !== customer) throw new Error(`the wallet asked for ${asked_to}`);

  step = "sweep";
  const swept = await sweep(minter);
  const credited = creditedEvent(swept, factory);
  if (credited?.id !== ID || credited.amount !== String(AMOUNT_UNITS)) throw new Error(`the event names ${JSON.stringify(credited)}`);
  show("swept", `${swept.txHash}, customer ${credited.id}`);

  if (values.record) {
    step = "record";
    let closed = 0;
    for (const tx of [swept.txHash, paid.tx]) {
      const answer = await pool.call("getTransaction", (server) => server._getTransaction(tx));
      closed = Number(answer.createdAt);
      saveEvidence(tx, answer);
    }
    const run = {
      recorded_at: new Date(closed * 1000).toISOString(),
      network: "testnet",
      wallet: { name: wallet.name, version: wallet.version, build: wallet.build.url, sha256: wallet.build.sha256 },
      payer,
      refused,
      twin,
      muxed,
      memo,
      deposit: {
        factory,
        customer,
        id: credited.id,
        address: deposit,
        amount: credited.amount,
        ...paid,
        sweep_tx: swept.txHash,
        sweep_ledger: swept.ledger,
      },
    };
    mkdirSync("fixtures/wallet", { recursive: true });
    writeFileSync(FIXTURE, `${JSON.stringify(run, null, 2)}\n`);
    console.log(`Recorded in ${FIXTURE}.`);
  }
} catch (error) {
  // Playwright repeats what it typed in its messages, so nothing of an error during the import is printed.
  console.error(`Failed at "${step}"${step === "import" ? "" : `: ${String(error?.message).split("\n")[0]}`}`);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
