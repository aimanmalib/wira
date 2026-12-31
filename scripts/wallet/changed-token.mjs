/**
 * The second sample token, whose `transfer` has the parameter `to_muxed`, sent to an M address from the send screen of the
 * Varial wallet on testnet, in a full Chromium.
 *
 *   npm run demo:wallet-fixed -- --out <folder>           one run; screenshots go to the folder
 *   npm run demo:wallet-fixed -- --out <folder> --record  also saves the payment in fixtures/wallet and deployments/testnet-evidence
 *
 * The recovery phrase stays in the memory of this process. Nothing is captured before the import is over.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Address, Keypair, nativeToScVal } from "@stellar/stellar-sdk/base";
import HDWallet from "stellar-hd-wallet";
import { encodeMuxed, RpcPool } from "@wira/core";
import { idEvent } from "@wira/core/router-demo";
import { TestnetClient } from "../../packages/core/dist/testnet-client.js";
import { loadConfig, loadDeployment, saveEvidence } from "../../dist/scripts/testnet/files.js";
import { openWallet, unpackWallet } from "./browser.mjs";
import { sendScreen } from "./send-screen.mjs";

const FIXTURE = "fixtures/wallet/varial-5.55.0.json";
const SYMBOL = "WMOCKM";
const AMOUNT = "1.5";
const AMOUNT_UNITS = 15_000_000n;
const MINTED = 1_000_000_000n;
const ID = "1042";

const { values } = parseArgs({ options: { out: { type: "string" }, record: { type: "boolean" } } });
if (!values.out) {
  console.error("Usage: npm run demo:wallet-fixed -- --out <folder> [--record]");
  process.exit(2);
}
mkdirSync(values.out, { recursive: true, mode: 0o700 });

const { wallet } = JSON.parse(readFileSync("wira.config.json", "utf8"));
const config = loadConfig();
const { passphrase, rpc } = config.networks.testnet;
const pool = new RpcPool(rpc, config.rpc);
const deployment = loadDeployment();
const token = deployment.sample_muxed_token.contract;
const to = encodeMuxed(deployment.deployer, BigInt(ID));

const show = (label, value) => console.log(`  ${label.padEnd(12)} ${value}`);
let step = "download";
let shots = 0;
const capture = (page, name) => page.screenshot({ path: join(values.out, `${String(++shots).padStart(2, "0")}-${name}.png`) });

const folder = mkdtempSync(join(tmpdir(), "wira-wallet-"));
try {
  const extension = await unpackWallet(wallet.build, folder);
  step = "fund the account";
  const words = HDWallet.generateMnemonic({ entropyBits: 128 });
  const payer = HDWallet.fromMnemonic(words).getPublicKey(0);
  await pool.call("friendbot", (server) => server.fundAddress(payer));
  const minter = new TestnetClient(pool, passphrase, Keypair.random());
  await minter.fund();
  await minter.call(token, "mint", new Address(payer).toScVal(), nativeToScVal(MINTED, { type: "i128" }));
  show("account", payer);

  const opened = await openWallet(extension, words, (name) => (step = name));
  let asked, paid;
  try {
    const send = sendScreen(opened, { symbol: SYMBOL, amount: AMOUNT, units: AMOUNT_UNITS, capture, onStep: (name) => (step = name) });
    await send.addToken("changed", token);
    await send.prepare("changed", token, to);
    const answered = send.simulation();
    await send.askAgain();
    asked = await answered;
    show("asked for", asked.asked_to);
    if (asked.asked_to !== to) throw new Error("the wallet asked its server about another destination");
    if (asked.answer === null) paid = await send.sign("changed", payer, pool);
    else await capture(opened.page, "changed-refused");
  } finally {
    await opened.context.close();
  }

  let fixed = { contract: token, to, id: ID, amount: String(AMOUNT_UNITS) };
  if (paid) {
    step = "read the event";
    const answer = await pool.call("getTransaction", (server) => server.getTransaction(paid.tx));
    const named = idEvent(answer, token, "transfer");
    if (named?.id !== ID || named.amount !== String(AMOUNT_UNITS)) throw new Error(`the event names ${JSON.stringify(named)}`);
    show("paid", `${paid.tx}, customer ${named.id}`);
    const raw = await pool.call("getTransaction", (server) => server._getTransaction(paid.tx));
    fixed = { recorded_at: new Date(Number(raw.createdAt) * 1000).toISOString(), payer, ...fixed, ...paid };
    if (values.record) saveEvidence(paid.tx, raw);
  } else {
    show("refused", asked.answer);
    fixed = { recorded_at: new Date().toISOString(), payer, ...fixed, answer: asked.answer };
  }
  if (values.record) {
    step = "record";
    const run = JSON.parse(readFileSync(FIXTURE, "utf8"));
    writeFileSync(FIXTURE, `${JSON.stringify({ ...run, fixed }, null, 2)}\n`);
    console.log(`Recorded in ${FIXTURE}.`);
  }
} catch (error) {
  // Playwright repeats what it typed in its messages, so nothing of an error during the import is printed.
  console.error(`Failed at "${step}"${step === "import" ? "" : `: ${String(error?.message).split("\n")[0]}`}`);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
