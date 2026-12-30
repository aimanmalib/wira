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
import { RpcPool, twinAddress } from "@wira/core";
import { TestnetClient } from "@wira/core/router-demo";
import { Address, Asset, Keypair, nativeToScVal, Operation } from "@stellar/stellar-sdk/base";
import {
  BUILDS,
  DEPOSIT_BUILD,
  loadConfig,
  loadDeployment,
  readOwnWasm,
  saveDeployment,
  saveEvidence,
  saveTwinAddresses,
  TWIN_BUILD,
  withContract,
  type Deployed,
  type DeployedFactory,
  type DeployedTwinFactory,
  type Part,
  type SampleTwin,
} from "./files.js";
import { run } from "./run.js";

/** 120 days, at about five seconds per ledger. */
const LIFE_IN_LEDGERS = 120 * 17_280;

type ConstructorArgs = ReturnType<typeof nativeToScVal>[];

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

  async function record(txHash: string): Promise<void> {
    saveEvidence(txHash, await pool.call("getTransaction", (server) => server._getTransaction(txHash)));
  }

  async function upload(file: string) {
    const { code, hash } = readOwnWasm(file);
    const { txHash } = await client.submit(Operation.uploadContractWasm({ wasm: code }));
    await record(txHash);
    return { hash, bytes: Buffer.from(hash, "hex"), tx: txHash };
  }

  async function deploy(part: Part, constructorArgs: ConstructorArgs = []): Promise<Deployed> {
    const file = BUILDS[part];
    const build = await upload(file);
    const create = await client.submit(
      Operation.createCustomContract({ address: new Address(deployer.publicKey()), wasmHash: build.bytes, constructorArgs }),
    );
    await record(create.txHash);
    const contract = Address.fromScVal(create.returnValue!).toString();
    await client.extendLife([contract], [build.bytes], LIFE_IN_LEDGERS);
    console.log(`${file.padEnd(26)} ${contract}`);
    return { contract, wasm_hash: build.hash, upload_tx: build.tx, deploy_tx: create.txHash };
  }

  /** The factory takes the hash of the build that it deploys at each deposit address. */
  async function deployFactory(): Promise<DeployedFactory> {
    const deposit = await upload(DEPOSIT_BUILD);
    await client.extendLife([], [deposit.bytes], LIFE_IN_LEDGERS);
    const factory = await deploy("deposit_factory", [nativeToScVal(deposit.bytes)]);
    return { ...factory, deposit_wasm_hash: deposit.hash, deposit_upload_tx: deposit.tx };
  }

  async function deployTwinFactory(): Promise<DeployedTwinFactory> {
    const twin = await upload(TWIN_BUILD);
    await client.extendLife([], [twin.bytes], LIFE_IN_LEDGERS);
    const factory = await deploy("twin_factory", [nativeToScVal(twin.bytes)]);
    return { ...factory, twin_wasm_hash: twin.hash, twin_upload_tx: twin.tx };
  }

  /** Opens the twin of the sample token, and saves what the factory answers for three tokens. */
  async function openTwin({ contract: factory }: Deployed, { contract: token }: Deployed, others: string[]): Promise<SampleTwin> {
    const opened = await client.call(factory, "open", new Address(token).toScVal());
    await record(opened.txHash);
    const contract = Address.fromScVal(opened.returnValue!).toString();
    if (contract !== twinAddress(passphrase, factory, token)) throw new Error(`the factory opened ${contract}, which is not the computed address`);
    await client.extendLife([contract], [], LIFE_IN_LEDGERS);
    console.log(`${"twin of the sample token".padEnd(26)} ${contract}`);

    const addresses = [];
    for (const other of [token, ...others, Asset.native().contractId(passphrase)]) {
      const twin = Address.fromScVal(await client.read(factory, "twin_of", new Address(other).toScVal())).toString();
      addresses.push({ contract: other, twin });
    }
    saveTwinAddresses({ network_passphrase: passphrase, factory, addresses });
    return { contract, token, open_tx: opened.txHash };
  }

  const deployers: Partial<Record<Part, () => Promise<Deployed>>> = { deposit_factory: deployFactory, twin_factory: deployTwinFactory };

  if (only !== undefined) {
    const part = only as Part;
    const before = loadDeployment();
    // Checked before anything is deployed, too: a refusal afterwards would leave a contract that no file names.
    if (before.deployer !== deployer.publicKey()) throw new Error(`--only needs the key of ${before.deployer}`);
    const next = withContract(before, deployer.publicKey(), part, await (deployers[part] ?? (() => deploy(part)))());
    // Saved first: the contract is there even when opening the twin fails.
    saveDeployment(next);
    if (!next.sample_twin && next.twin_factory) {
      saveDeployment({ ...next, sample_twin: await openTwin(next.twin_factory, next.sample_token, [next.sample_muxed_token.contract]) });
    }
  } else {
    const router = await deploy("router");
    const sample_token = await deploy("sample_token");
    const receiver = await deploy("receiver");
    const sample_muxed_token = await deploy("sample_muxed_token");
    const deposit_factory = await deployFactory();
    const twin_factory = await deployTwinFactory();
    const sample_twin = await openTwin(twin_factory, sample_token, [sample_muxed_token.contract]);
    // Older recorded runs belong to older contracts, so they are not carried over.
    saveDeployment({
      network: "testnet",
      deployer: deployer.publicKey(),
      router,
      sample_token,
      receiver,
      sample_muxed_token,
      deposit_factory,
      twin_factory,
      sample_twin,
    });
  }
  console.log("Wrote deployments/testnet.json. Next, with -- --record: npm run demo:testnet, compare:testnet, demo:deposit and demo:twin");
});
