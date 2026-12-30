import {
  Contract,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  type Keypair,
  type nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Api, assembleTransaction, type Server } from "@stellar/stellar-sdk/rpc";
import type { RpcPool } from "./rpc.js";
import { shortError } from "./simulate.js";

type SorobanData = ReturnType<SorobanDataBuilder["build"]>;
type ScVal = ReturnType<typeof nativeToScVal>;
type OperationXdr = ReturnType<typeof Operation.extendFootprintTtl>;

/** The contract or the host refused the call, so nothing was sent. */
export class CallRefusedError extends Error {
  override readonly name = "CallRefusedError";
}

const FEE = "1000000";
const TIMEOUT_S = 120;
const POLL_ATTEMPTS = 60;
const POLL_MS = 1000;

/** Signs with one test account and waits for every transaction. Once `signal` is aborted, it sends nothing more. */
export class TestnetClient {
  constructor(
    private readonly pool: RpcPool,
    private readonly passphrase: string,
    private readonly signer: Keypair,
    private readonly signal?: AbortSignal,
  ) {}

  private ask<T>(method: string, request: (server: Server) => Promise<T>): Promise<T> {
    return this.pool.call(method, request, this.signal);
  }

  /** Creates the account with friendbot. A retry finds it already there. */
  async fund(): Promise<void> {
    const address = this.signer.publicKey();
    await this.ask("friendbot", async (server) => {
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

  /** What a function returns. Simulated only: nothing is signed or sent. */
  async read(contract: string, method: string, ...args: ScVal[]): Promise<ScVal> {
    const { simulation } = await this.simulate(new Contract(contract).call(method, ...args));
    if (!simulation.result) throw new Error(`${method} returned nothing`);
    return simulation.result.retval;
  }

  /** Keeps contracts and builds readable for `ledgers` more ledgers. A new one is archived after about a week. */
  extendLife(contracts: string[], wasmHashes: Uint8Array[], ledgers: number) {
    const keys = [
      ...contracts.map((contract) => new Contract(contract).getFootprint()),
      ...wasmHashes.map((hash) => xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash }))),
    ];
    const data = new SorobanDataBuilder().setReadOnly(keys).build();
    return this.submit(Operation.extendFootprintTtl({ extendTo: ledgers }), data);
  }

  private async simulate(operation: OperationXdr, footprint?: SorobanData) {
    const account = await this.ask("getLedgerEntries", (server) => server.getAccount(this.signer.publicKey()));
    const builder = new TransactionBuilder(account, { fee: FEE, networkPassphrase: this.passphrase })
      .addOperation(operation)
      .setTimeout(TIMEOUT_S);
    if (footprint) builder.setSorobanData(footprint);
    const draft = builder.build();
    const simulation = await this.ask("simulateTransaction", (server) => server.simulateTransaction(draft));
    if (Api.isSimulationError(simulation)) throw new CallRefusedError(shortError(simulation.error));
    return { draft, simulation };
  }

  async submit(operation: OperationXdr, footprint?: SorobanData): Promise<Api.GetSuccessfulTransactionResponse> {
    const { draft, simulation } = await this.simulate(operation, footprint);
    const transaction = assembleTransaction(draft, simulation).build();
    transaction.sign(this.signer);

    // Sending the same signed transaction again is harmless: it can only be applied once.
    const { hash } = await this.ask("sendTransaction", async (server) => {
      const sent = await server.sendTransaction(transaction);
      if (sent.status === "TRY_AGAIN_LATER") throw new Error("the network asked to try again later");
      return sent;
    });
    const result = await this.ask("getTransaction", (server) =>
      server.pollTransaction(hash, {
        attempts: POLL_ATTEMPTS,
        sleepStrategy: () => {
          this.signal?.throwIfAborted();
          return POLL_MS;
        },
      }),
    );
    if (result.status !== Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${hash}: ${result.status}`);
    return result;
  }
}
