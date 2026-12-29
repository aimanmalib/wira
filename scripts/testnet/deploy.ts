/**
 * Deploys the three contracts in `fixtures/own-wasm` to testnet and writes `deployments/testnet.json`.
 *
 * The deployer key comes from TESTNET_DEPLOYER_SECRET. Without it, a new key is made and forgotten afterwards, which
 * is enough: no contract gives its deployer any rights.
 */
import { RpcPool } from "@wira/core";
import { TestnetClient } from "@wira/core/router-demo";
import { Address, Keypair, Operation } from "@stellar/stellar-sdk/base";
import { loadConfig, readOwnWasm, saveDeployment, saveEvidence, type Deployed } from "./files.js";
import { run } from "./run.js";

/** 120 days, at about five seconds per ledger. */
const LIFE_IN_LEDGERS = 120 * 17_280;

await run(async () => {
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const secret = process.env["TESTNET_DEPLOYER_SECRET"];
  const deployer = secret ? Keypair.fromSecret(secret) : Keypair.random();
  const client = new TestnetClient(pool, passphrase, deployer);
  await client.fund();
  console.log(`Deployer ${deployer.publicKey()}`);

  async function deploy(file: string): Promise<Deployed> {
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

  const router = await deploy("router.wasm");
  const sample_token = await deploy("sample_legacy_token.wasm");
  const receiver = await deploy("omnibus_demo.wasm");
  // An older demo run belongs to older contracts, so it is not carried over.
  saveDeployment({ network: "testnet", deployer: deployer.publicKey(), router, sample_token, receiver });
  console.log("Wrote deployments/testnet.json. Next: npm run demo:testnet -- --record");
});
