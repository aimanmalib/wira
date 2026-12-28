import { errorMessage, shortError, type RpcPool } from "@wira/core";
import {
  Contract,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  type Keypair,
  type nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Api, assembleTransaction } from "@stellar/stellar-sdk/rpc";

type SorobanData = ReturnType<SorobanDataBuilder["build"]>;
type ScVal = ReturnType<typeof nativeToScVal>;

/** The contract or the host refused the call, so nothing was sent. */
export class CallRefusedError extends Error {
  override readonly name = "CallRefusedError";
}

const FEE = "1000000";
const TIMEOUT_S = 120;
const POLL_ATTEMPTS = 60;

/** Signs with one test account and waits for every transaction. */
export class TestnetClient {
  constructor(
    private readonly pool: RpcPool,
    private readonly passphrase: string,
    private readonly signer: Keypair,
  ) {}

  /** Creates the account with friendbot. A retry finds it already there. */
  async fund(): Promise<void> {
    const address = this.signer.publicKey();
    await this.pool.call("friendbot", async (server) => {
      try {
        await server.getAccount(address);
      } catch {
        await server.fundAddress(address);
      }
    });
  }

  call(contract: string, method: string, ...args: ScVal[]) {
    return this.submit(new Contract(contract).call(method, ...args));
  }

  /** Keeps a contract and its code readable for `ledgers` more ledgers. A new one is archived after about a week. */
  extendLife(contract: string, wasmHash: Uint8Array, ledgers: number) {
    const footprint = new Contract(contract).getFootprint();
    const code = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: wasmHash }));
    const data = new SorobanDataBuilder().setReadOnly([footprint, code]).build();
    return this.submit(Operation.extendFootprintTtl({ extendTo: ledgers }), data);
  }

  async submit(
    operation: ReturnType<typeof Operation.extendFootprintTtl>,
    footprint?: SorobanData,
  ): Promise<Api.GetSuccessfulTransactionResponse> {
    const account = await this.pool.call("getLedgerEntries", (server) => server.getAccount(this.signer.publicKey()));
    const builder = new TransactionBuilder(account, { fee: FEE, networkPassphrase: this.passphrase })
      .addOperation(operation)
      .setTimeout(TIMEOUT_S);
    if (footprint) builder.setSorobanData(footprint);
    const draft = builder.build();
    const simulation = await this.pool.call("simulateTransaction", (server) => server.simulateTransaction(draft));
    if (Api.isSimulationError(simulation)) throw new CallRefusedError(shortError(simulation.error));
    const transaction = assembleTransaction(draft, simulation).build();
    transaction.sign(this.signer);

    // Sending the same signed transaction again is harmless: it can only be applied once.
    const { hash } = await this.pool.call("sendTransaction", async (server) => {
      const sent = await server.sendTransaction(transaction);
      if (sent.status === "TRY_AGAIN_LATER") throw new Error("the network asked to try again later");
      return sent;
    });
    const result = await this.pool.call("getTransaction", (server) =>
      server.pollTransaction(hash, { attempts: POLL_ATTEMPTS }),
    );
    if (result.status !== Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${hash}: ${result.status}`);
    return result;
  }
}

/** Runs a script. Only the message of an error is printed, never the objects behind it. */
export async function run(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error) {
    console.error(`Failed: ${errorMessage(error)}`);
    process.exitCode = 1;
  }
}
