import {
  Contract,
  Operation,
  SorobanDataBuilder,
  Keypair,
  TransactionBuilder,
  type Transaction,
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

/** An account that signs somewhere else, such as in a wallet. */
export interface Signer {
  address: string;
  sign(transaction: Transaction): Promise<Transaction>;
  /** How long a transaction stays valid, which includes the time to sign it. */
  seconds: number;
  /** Stroops offered for a place in a ledger, next to the fee for the resources of the call. */
  inclusionFee?: number;
}

const INCLUSION_FEE = 1_000_000;
const TIMEOUT_S = 120;
const POLL_ATTEMPTS = 60;
const POLL_MS = 1000;

/** Signs with a key that this process holds. */
export const keySigner = (key: Keypair): Signer => ({
  address: key.publicKey(),
  seconds: TIMEOUT_S,
  sign: async (transaction) => {
    transaction.sign(key);
    return transaction;
  },
});

/** Pays from one account and waits for every transaction. Once `signal` is aborted, it sends nothing more. */
export class TestnetClient {
  readonly signer: Signer;

  constructor(
    private readonly pool: RpcPool,
    private readonly passphrase: string,
    signer: Keypair | Signer,
    private readonly signal?: AbortSignal,
  ) {
    this.signer = signer instanceof Keypair ? keySigner(signer) : signer;
  }

  private ask<T>(method: string, request: (server: Server) => Promise<T>): Promise<T> {
    return this.pool.call(method, request, this.signal);
  }

  /** Creates the account with friendbot. A retry finds it already there. */
  async fund(): Promise<void> {
    const { address } = this.signer;
    await this.ask("friendbot", async (server) => {
      try {
        await server.getAccount(address);
      } catch {
        await server.fundAddress(address);
      }
    });
  }

  /** Whether the account is on the network. */
  async exists(): Promise<boolean> {
    const accountId = Keypair.fromPublicKey(this.signer.address).xdrPublicKey();
    const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }));
    const { entries } = await this.ask("getLedgerEntries", (server) => server.getLedgerEntries(key));
    return entries.length > 0;
  }

  call(contract: string, method: string, ...args: ScVal[]) {
    return this.submit(new Contract(contract).call(method, ...args));
  }

  /** What a function returns. Simulated only: nothing is signed or sent. */
  async read(contract: string, method: string, ...args: ScVal[]): Promise<ScVal> {
    return (await this.readAt(contract, method, ...args)).value;
  }

  /** The same, with the ledger it was read at. */
  async readAt(contract: string, method: string, ...args: ScVal[]): Promise<{ value: ScVal; ledger: number }> {
    const { simulation } = await this.simulate(new Contract(contract).call(method, ...args));
    if (!simulation.result) throw new Error(`${method} returned nothing`);
    return { value: simulation.result.retval, ledger: simulation.latestLedger };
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
    const account = await this.ask("getLedgerEntries", (server) => server.getAccount(this.signer.address));
    const builder = new TransactionBuilder(account, { fee: String(this.signer.inclusionFee ?? INCLUSION_FEE), networkPassphrase: this.passphrase })
      .addOperation(operation)
      .setTimeout(this.signer.seconds);
    if (footprint) builder.setSorobanData(footprint);
    const draft = builder.build();
    const simulation = await this.ask("simulateTransaction", (server) => server.simulateTransaction(draft));
    if (Api.isSimulationError(simulation)) throw new CallRefusedError(shortError(simulation.error));
    return { draft, simulation };
  }

  async submit(operation: OperationXdr, footprint?: SorobanData): Promise<Api.GetSuccessfulTransactionResponse> {
    const { draft, simulation } = await this.simulate(operation, footprint);
    const transaction = await this.signer.sign(assembleTransaction(draft, simulation).build());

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
