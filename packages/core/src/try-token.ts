/**
 * One customer payment in a real token, on the network as it is now, with contracts that are not deployed there.
 *
 * A public RPC node runs the whole call in one simulation. Two contracts that are already on mainnet carry it: the open
 * part of the Stellar Registry uploads a build and creates a contract from it, and a multicall makes the calls in order.
 * The node throws everything away afterwards. Nothing is signed or sent, and no address in here can receive money.
 */
import { Account, Address, Contract, TransactionBuilder, hash, nativeToScVal, xdr } from "@stellar/stellar-sdk/base";
import type { TokenRecord } from "./atlas.js";
import type { NetworkConfig, TryConfig, WiraConfig } from "./config.js";
import { depositAddress } from "./deposit-address.js";
import { deployedAddress } from "./deployed-address.js";
import { Participants } from "./holders.js";
import { field, toPlain, type Json } from "./json.js";
import type { RouteOutcome } from "./routes.js";
import type { RpcPool } from "./rpc.js";
import { muxedIdOf, shortError } from "./simulate.js";
import { encodeMuxed } from "./strkey.js";
import { twinAddress } from "./twin-address.js";

type ScVal = ReturnType<typeof nativeToScVal>;

/** The builds in `fixtures/own-wasm`. */
export interface TryBuilds {
  deposit: Uint8Array;
  deposit_factory: Uint8Array;
  twin: Uint8Array;
  twin_factory: Uint8Array;
}

export interface TryPayment {
  token: string;
  /** Pays one unit. It has to hold the token. */
  holder: string;
  /** Receives: a contract for the W address, an account for the M address. */
  to: { contract: string; account: string };
  id: string;
}

export interface TryResult {
  ledger: number;
  /** The four ways, each with one unit to the same recipient. */
  plain: RouteOutcome;
  muxed: RouteOutcome;
  deposit: RouteOutcome;
  twin_w: RouteOutcome;
  twin_m: RouteOutcome;
  /** Who would have to sign, besides the account that pays the fee. A simulation notes it and checks no signature. */
  signers: string[];
}

/** Any 32 bytes: they only have to differ, because the two factories exist inside this call alone. */
const TWINS_SALT = new Uint8Array(32).fill(1);
const DEPOSITS_SALT = new Uint8Array(32).fill(2);
const VERSION = "0.0.1";

const text = (value: string) => xdr.ScVal.scvString(value);
const bytes = (value: Uint8Array) => xdr.ScVal.scvBytes(Buffer.from(value));
const list = (values: ScVal[]) => xdr.ScVal.scvVec(values);
const address = (value: string) => new Address(value).toScVal();
const ONE = nativeToScVal(1n, { type: "i128" });

interface Call {
  contract: string;
  method: string;
  args: ScVal[];
}

/** The calls in order. The reader below finds each answer by its name. */
function callsOf({ passphrase }: NetworkConfig, config: TryConfig, builds: TryBuilds, { token, holder, to, id }: TryPayment) {
  const twins = deployedAddress(passphrase, config.caller, TWINS_SALT);
  const factory = deployedAddress(passphrase, config.caller, DEPOSITS_SALT);
  const twin = twinAddress(passphrase, twins, token);
  const customer = depositAddress(passphrase, factory, to.contract, id);
  const w = encodeMuxed(to.contract, id);
  const m = encodeMuxed(to.account, id);

  const registry = (method: string, ...args: ScVal[]): Call => ({ contract: config.registry, method, args });
  const publish = (name: string, build: Uint8Array) => registry("publish", text(name), address(config.caller), bytes(build), text(VERSION));
  const create = (name: string, child: Uint8Array, salt: Uint8Array) =>
    registry("deploy_unnamed", text(name), xdr.ScVal.scvVoid(), list([bytes(hash(Buffer.from(child)))]), bytes(salt), address(config.caller));
  const pay = (contract: string, destination: string): Call => ({ contract, method: "transfer", args: [address(holder), address(destination), ONE] });
  const balance = (of: string): Call => ({ contract: token, method: "balance", args: [address(of)] });

  const calls: [string, Call][] = [
    ["", publish("wira-deposit", builds.deposit)],
    ["", publish("wira-deposits", builds.deposit_factory)],
    ["", publish("wira-twin", builds.twin)],
    ["", publish("wira-twins", builds.twin_factory)],
    ["", create("wira-twins", builds.twin, TWINS_SALT)],
    ["", create("wira-deposits", builds.deposit, DEPOSITS_SALT)],
    ["w0", balance(to.contract)],
    ["plain", pay(token, to.contract)],
    ["w1", balance(to.contract)],
    ["muxed", pay(token, w)],
    ["w2", balance(to.contract)],
    ["to_customer", pay(token, customer)],
    ["sweep", { contract: factory, method: "sweep", args: [address(token), address(w)] }],
    ["w3", balance(to.contract)],
    ["open", { contract: twins, method: "open", args: [address(token)] }],
    ["twin_w", pay(twin, w)],
    ["w4", balance(to.contract)],
    ["m0", balance(to.account)],
    ["twin_m", pay(twin, m)],
    ["m1", balance(to.account)],
  ];
  return { calls, twin, factory };
}

/** Pays one unit of `payment.token` in each way, in one read-only call. */
export async function tryToken(pool: RpcPool, network: NetworkConfig, config: TryConfig, builds: TryBuilds, payment: TryPayment): Promise<TryResult> {
  const { calls, twin, factory } = callsOf(network, config, builds, payment);
  // The setup has to work. A payment may fail, and the calls after it still run.
  const steps = calls.map(([name, { contract, method, args }]) =>
    list([address(contract), xdr.ScVal.scvSymbol(method), list(args), xdr.ScVal.scvBool(name !== "")]));
  const transaction = new TransactionBuilder(new Account(config.caller, "0"), { fee: "100", networkPassphrase: network.passphrase })
    .addOperation(new Contract(config.multicall).call("exec", address(config.caller), list(steps)))
    .setTimeout(0)
    .build();
  // The deposit contract pays with its own word, below the first call. Without this mode a node refuses to note that.
  const answer = await pool.call("simulateTransaction", (server) => server.simulateTransaction(transaction, undefined, "record_allow_nonroot"));
  if ("error" in answer) throw new TryError(`The node did not run the call: ${shortError(answer.error)}`);
  if (!("result" in answer) || !answer.result) throw new TryError("The node gave no result for the call");

  const values = field(toPlain(answer.result.retval), "vec");
  if (!Array.isArray(values) || values.length !== calls.length) throw new TryError("The multicall gave another number of answers");
  return readTry(new Map(calls.map(([name], index) => [name, values[index]!])), toPlain(answer.events), toPlain(answer.result.auth), {
    ledger: answer.latestLedger, token: payment.token, id: payment.id, caller: config.caller, twin, factory,
  });
}

export class TryError extends Error {
  override readonly name = "TryError";
}

interface Context {
  ledger: number;
  token: string;
  id: string;
  caller: string;
  twin: string;
  factory: string;
}

/** Reads the answers of the calls by name, the events and the list of signatures, all as XDR-JSON. */
export function readTry(answers: Map<string, Json>, events: Json, auth: Json, { ledger, token, id, caller, twin, factory }: Context): TryResult {
  const amount = (name: string) => {
    const value = field(answers.get(name), "i128");
    return typeof value === "string" ? BigInt(value) : null;
  };
  const grew = (before: string, after: string) => {
    const [first, second] = [amount(before), amount(after)];
    return first !== null && second !== null && second > first;
  };
  const errorOf = (...names: string[]) => {
    for (const name of names) {
      const error = field(answers.get(name), "error");
      if (error !== undefined) return JSON.stringify(error);
    }
    return null;
  };
  const named = namedIds(events, id);
  // Two payments go through the twin, so each needs its own event.
  const throughTwin = named.get(twin) ?? 0;
  const outcome = (arrived: boolean, isNamed: boolean, error: string | null): RouteOutcome => ({ arrived, named: arrived && isNamed, error });
  const paidW = grew("w3", "w4");
  const paidM = grew("m0", "m1");
  const signers = (Array.isArray(auth) ? auth : []).map(signerOf).filter((signer) => signer !== null && signer !== caller);
  return {
    ledger,
    plain: outcome(grew("w0", "w1"), false, errorOf("plain")),
    muxed: outcome(grew("w1", "w2"), (named.get(token) ?? 0) > 0, errorOf("muxed")),
    deposit: outcome(grew("w2", "w3"), (named.get(factory) ?? 0) > 0, errorOf("to_customer", "sweep")),
    twin_w: outcome(paidW, throughTwin >= 1, errorOf("open", "twin_w")),
    twin_m: outcome(paidM, throughTwin >= (paidW ? 2 : 1), errorOf("open", "twin_m")),
    signers: [...new Set(signers)] as string[],
  };
}

/** The address behind one entry, or null for the account that pays the fee, which signs the transaction itself. */
function signerOf(entry: Json): string | null {
  const credentials = field(entry, "credentials");
  for (const kind of ["address", "address_v2", "address_with_delegates"]) {
    const signer = field(field(credentials, kind), "address");
    if (typeof signer === "string") return signer;
  }
  return null;
}

/** How many events of each contract hold the customer number. Events of a call that was rolled back do not count. */
function namedIds(events: Json, id: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of Array.isArray(events) ? events : []) {
    const event = field(entry, "event");
    const contract = field(event, "contract_id");
    if (field(entry, "in_successful_contract_call") !== true || field(event, "type") !== "contract" || typeof contract !== "string") continue;
    if (muxedIdOf(field(field(field(event, "body"), "v0"), "data") ?? null) !== id) continue;
    counts.set(contract, (counts.get(contract) ?? 0) + 1);
  }
  return counts;
}

/** The balances of several addresses in one read, largest first. A failing token gives an empty list. */
export async function balancesOf(pool: RpcPool, network: NetworkConfig, config: TryConfig, token: string, holders: string[]): Promise<{ holder: string; balance: bigint }[]> {
  if (holders.length === 0) return [];
  const steps = holders.map((holder) => list([address(token), xdr.ScVal.scvSymbol("balance"), list([address(holder)]), xdr.ScVal.scvBool(true)]));
  const transaction = new TransactionBuilder(new Account(config.caller, "0"), { fee: "100", networkPassphrase: network.passphrase })
    .addOperation(new Contract(config.multicall).call("exec", address(config.caller), list(steps)))
    .setTimeout(0)
    .build();
  const answer = await pool.call("simulateTransaction", (server) => server.simulateTransaction(transaction));
  const values = "result" in answer && answer.result ? field(toPlain(answer.result.retval), "vec") : null;
  if (!Array.isArray(values)) return [];
  return holders
    .map((holder, index) => ({ holder, balance: BigInt(String(field(values[index], "i128") ?? "0")) }))
    .filter(({ balance }) => balance > 0n)
    .sort((a, b) => (a.balance < b.balance ? 1 : a.balance > b.balance ? -1 : 0));
}

/** A payment to try, with what the atlas knows about the token already. */
export interface TryQuestion {
  token: string;
  /** The customer number that has to arrive. */
  id: string;
  record?: Pick<TokenRecord, "dynamic"> | undefined;
  /** Pays, instead of somebody who is found here. */
  holder?: string | undefined;
}

/** Finds somebody who holds the token, and pays one unit from there. Null when nobody was found. */
export async function tryPayment(
  pool: RpcPool, config: WiraConfig, network: NetworkConfig, builds: TryBuilds, { token, id, record, holder }: TryQuestion,
): Promise<{ holder: string; result: TryResult } | null> {
  // A token with an allow list refuses the probe address, so the atlas noted recipients that it lets take part.
  const to = {
    contract: record?.dynamic.contract_dest?.to ?? network.probe.contract,
    account: record?.dynamic.account_dest?.to ?? network.probe.account,
  };
  const richest = async (holders: string[]) => (await balancesOf(pool, network, config.try, token, holders))[0]?.holder;
  const known = holder ?? record?.dynamic.holder;
  let payer = known ? await richest([known]) : undefined;
  // The holder in the atlas can have sold since. The latest recipients have not had long to do so.
  if (!payer && !holder) payer = await richest(await new Participants(pool, token, config.holders, [to.contract, to.account]).payers());
  if (!payer) return null;
  return { holder: payer, result: await tryToken(pool, network, config.try, builds, { token, holder: payer, to, id }) };
}
