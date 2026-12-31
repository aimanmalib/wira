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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Address, Keypair, nativeToScVal, scValToNative } from "@stellar/stellar-sdk/base";
import HDWallet from "stellar-hd-wallet";
import { depositAddress, encodeMuxed, RpcPool } from "@wira/core";
import { creditedEvent } from "@wira/core/deposit-demo";
import { TestnetClient } from "../../packages/core/dist/testnet-client.js";
import { loadConfig, loadDeployment, saveEvidence } from "../../dist/scripts/testnet/files.js";
import { openWallet, unpackWallet } from "./browser.mjs";
import { FAILED, sendScreen } from "./send-screen.mjs";

const FIXTURE = "fixtures/wallet/varial-5.55.0.json";
const SYMBOL = "WMOCK";
const AMOUNT = "1.5";
const AMOUNT_UNITS = 15_000_000n;
const MINTED = 1_000_000_000n;
/** The customer number that each payment is for. */
const ID = "1042";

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

async function capture(page, name) {
  await page.screenshot({ path: join(out, `${String(++shots).padStart(2, "0")}-${name}.png`) });
}

/** The twin, which the wallet accepts for this destination and its server does not. Nothing is signed. */
async function sendTwin(send, page, name, to, memo) {
  await send.prepare(name, twin, to);
  const asked = send.simulation();
  if (memo) {
    await page.getByTestId("send-amount-btn-memo").click();
    await page.getByTestId("edit-memo-input").fill(memo);
    await page.getByTestId("edit-memo-input").press("Enter");
  } else {
    await send.askAgain();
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
async function payDeposit(send, payer) {
  await send.prepare("deposit", token, deposit);
  await send.askAgain();
  const paid = await send.sign("deposit", payer, pool);
  show("deposit", paid.tx);
  return paid;
}

const sweep = (client) => client.call(factory, "sweep", new Address(token).toScVal(), new Address(customer).toScVal());

const folder = mkdtempSync(join(tmpdir(), "wira-wallet-"));
try {
  const extension = await unpackWallet(wallet.build, folder);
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

  const opened = await openWallet(extension, words, (name) => (step = name));
  const send = sendScreen(opened, { symbol: SYMBOL, amount: AMOUNT, units: AMOUNT_UNITS, capture, onStep: (name) => (step = name) });
  let refused, muxed, memo, paid;
  try {
    await send.addToken("token", token);
    await send.prepare("token", token, customer);
    const banner = opened.page.getByTestId("send-amount-muxed-banner");
    const text = (await banner.innerText()).split("\n").at(-1).trim();
    await opened.page.waitForTimeout(800);
    await capture(opened.page, "token-refused");
    if (await opened.page.getByTestId("send-amount-btn-continue").isEnabled()) throw new Error("the wallet would send the token itself");
    refused = { contract: token, to: customer, text };
    show("token", text);
    paid = await payDeposit(send, payer);
    await send.addToken("twin", twin);
    muxed = await sendTwin(send, opened.page, "twin-muxed", customer);
    memo = await sendTwin(send, opened.page, "twin-memo", receiver, ID);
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
    // The payment from the pay page and that of the changed token are runs of their own: pay-page.mjs and changed-token.mjs.
    const { page, fixed } = existsSync(FIXTURE) ? JSON.parse(readFileSync(FIXTURE, "utf8")) : {};
    if (page) run.page = page;
    if (fixed) run.fixed = fixed;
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
