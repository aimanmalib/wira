/**
 * Deploys the contracts in `fixtures/own-wasm` to testnet and writes `deployments/testnet.json`.
 *
 *   npm run deploy:testnet                                  all of them, each at a new address
 *   npm run deploy:testnet -- --only sample_muxed_token     one of them; the other addresses stay
 *
 * The deployer key comes from TESTNET_DEPLOYER_SECRET. Without it, a new key is made and forgotten afterwards, which
 * is enough: no contract gives its deployer any rights.
 */
import { parseArgs } from "node:util";
import { RpcPool } from "@wira/core";
import { TestnetClient } from "@wira/core/router-demo";
import { Address, Keypair, Operation } from "@stellar/stellar-sdk/base";
import {
  BUILDS,
  loadConfig,
  loadDeployment,
  readOwnWasm,
  saveDeployment,
  saveEvidence,
  withContract,
  type Deployed,
  type Part,
} from "./files.js";
import { run } from "./run.js";

/** 120 days, at about five seconds per ledger. */
const LIFE_IN_LEDGERS = 120 * 17_280;

await run(async () => {
  const { only } = parseArgs({ options: { only: { type: "string" } } }).values;
  if (only !== undefined && !Object.hasOwn(BUILDS, only)) {
    throw new Error(`--only takes one of ${Object.keys(BUILDS).join(", ")}`);
  }
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const secret = process.env["TESTNET_DEPLOYER_SECRET"];
  const deployer = secret ? Keypair.fromSecret(secret) : Keypair.random();
  const client = new TestnetClient(pool, passphrase, deployer);
  await client.fund();
  console.log(`Deployer ${deployer.publicKey()}`);

  async function deploy(part: Part): Promise<Deployed> {
    const file = BUILDS[part];
    const { code, hash } = readOwnWasm(file);
    const wasmHash = Buffer.from(hash, "hex");
    const upload = await client.submit(Operation.uploadContractWasm({ wasm: code }));
    const create = await client.submit(
      Operation.createCustomContract({ address: new Address(deployer.publicKey()), wasmHash }),
    );
    for (const { txHash } of [upload, create]) {
      saveEvidence(txHash, await pool.call("getTransaction", (server) => server._getTransaction(txHash)));
    }
    const contract = Address.fromScVal(create.returnValue!).toString();
    await client.extendLife(contract, wasmHash, LIFE_IN_LEDGERS);
    console.log(`${file.padEnd(26)} ${contract}`);
    return { contract, wasm_hash: hash, upload_tx: upload.txHash, deploy_tx: create.txHash };
  }

  if (only !== undefined) {
    const before = loadDeployment();
    // Checked before anything is deployed, too: a refusal afterwards would leave a contract that no file names.
    if (before.deployer !== deployer.publicKey()) throw new Error(`--only needs the key of ${before.deployer}`);
    saveDeployment(withContract(before, deployer.publicKey(), only as Part, await deploy(only as Part)));
  } else {
    const router = await deploy("router");
    const sample_token = await deploy("sample_token");
    const receiver = await deploy("receiver");
    const sample_muxed_token = await deploy("sample_muxed_token");
    // Older recorded runs belong to older contracts, so they are not carried over.
    saveDeployment({ network: "testnet", deployer: deployer.publicKey(), router, sample_token, receiver, sample_muxed_token });
  }
  console.log("Wrote deployments/testnet.json. Next: npm run demo:testnet -- --record and npm run compare:testnet -- --record");
});
