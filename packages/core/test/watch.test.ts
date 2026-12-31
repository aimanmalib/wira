import { Contract, Keypair, nativeToScVal, Networks, type Transaction } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import { depositAddress } from "../src/deposit-address.js";
import type { EventFilter } from "../src/deposits.js";
import { RpcPool } from "../src/rpc.js";
import { encodeMuxed, parseAddress } from "../src/strkey.js";
import { twinAddress } from "../src/twin-address.js";
import {
  cappedSigner,
  readWatchList,
  watch,
  Watcher,
  WatchError,
  type Sweeper,
  type WatchedPayment,
  type WatchOptions,
  type WatchState,
  type WatchStore,
} from "../src/watch.js";
import deployment from "../../../deployments/testnet.json" with { type: "json" };

const A = deployment.sample_token.contract;
const B = deployment.sample_muxed_token.contract;
const contracts = { router: deployment.router.contract, factory: deployment.deposit_factory.contract, twinFactory: deployment.twin_factory.contract };
const passphrase = Networks.TESTNET;
const PAYER = deployment.demo.payer;
const list = { receiver: deployment.receiver.contract, tokens: [A, B], customers: ["1", "2", "18446744073709551615"] };
const [ONE, TWO, THREE] = list.customers as [string, string, string];
const START = 100;

const scAddress = (value: string) => nativeToScVal(value, { type: "address" });
const topic = (name: string) => nativeToScVal(name, { type: "symbol" });
const withId = (amount: bigint, id: string) =>
  nativeToScVal({ amount, to_muxed_id: BigInt(id) }, { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "u64"] } });

type ScVal = ReturnType<typeof nativeToScVal>;
interface Emitted {
  id: string;
  ledger: number;
  contractId: Contract;
  topic: ScVal[];
  value: ScVal;
  txHash: string;
}
interface EventRequest {
  cursor: string;
  limit: number;
  filters: EventFilter[];
}

/** As an endpoint does it: `*` is any one topic, and `**` at the end is any number of them. */
function matches({ contractId, topic }: Emitted, { contractIds, topics }: EventFilter): boolean {
  if (!contractIds.includes(contractId.contractId())) return false;
  return topics.some((pattern) => {
    const open = pattern.at(-1) === "**";
    const fixed = open ? pattern.slice(0, -1) : pattern;
    if (open ? topic.length < fixed.length : topic.length !== fixed.length) return false;
    return fixed.every((segment, index) => segment === "*" || segment === topic[index]!.toXDR("base64"));
  });
}

/** A network in memory: each call closes one ledger. */
class Network {
  readonly events: Emitted[] = [];
  readonly balances = new Map<string, bigint>();
  ledger = START;
  oldest = 1;

  private emit(contract: string, topics: ScVal[], value: ScVal) {
    const id = `${String((BigInt(this.ledger) << 32n) + 4096n).padStart(19, "0")}-${String(this.events.length).padStart(10, "0")}`;
    this.events.push({ id, ledger: this.ledger, contractId: new Contract(contract), topic: topics, value, txHash: `tx${this.ledger}` });
  }
  private plain(token: string, to: string, amount: bigint) {
    this.balances.set(`${to}/${token}`, (this.balances.get(`${to}/${token}`) ?? 0n) + amount);
    this.emit(token, [topic("transfer"), scAddress(PAYER), scAddress(to)], nativeToScVal(amount, { type: "i128" }));
  }
  toDeposit(id: string, token: string, amount: bigint) {
    this.ledger++;
    this.plain(token, depositAddress(passphrase, contracts.factory, list.receiver, id), amount);
  }
  direct(id: string, amount: bigint) {
    this.ledger++;
    this.emit(B, [topic("transfer"), scAddress(PAYER), scAddress(list.receiver)], withId(amount, id));
  }
  viaTwin(id: string, amount: bigint) {
    this.ledger++;
    this.plain(A, list.receiver, amount);
    this.emit(twinAddress(passphrase, contracts.twinFactory, A), [topic("transfer"), scAddress(PAYER), scAddress(list.receiver)], withId(amount, id));
  }
  viaRouter(id: string, amount: bigint) {
    this.ledger++;
    this.plain(A, list.receiver, amount);
    this.emit(contracts.router, [topic("routed"), scAddress(list.receiver), scAddress(A)], withId(amount, id));
  }
  sweep(token: string, to: string) {
    const { id } = parseAddress(to) as { id: bigint };
    const deposit = depositAddress(passphrase, contracts.factory, list.receiver, id);
    const amount = this.balances.get(`${deposit}/${token}`) ?? 0n;
    if (amount === 0n) throw new Error("Error(Contract, #3)");
    this.ledger++;
    this.balances.set(`${deposit}/${token}`, 0n);
    this.plain(token, list.receiver, amount);
    this.emit(contracts.factory, [topic("credited"), scAddress(list.receiver), scAddress(token)], withId(amount, String(id)));
    return `tx${this.ledger}`;
  }
  /** What the deposit addresses still hold. */
  waiting = () => [...this.balances].filter(([key, amount]) => !key.startsWith(list.receiver) && amount > 0n);

  getEvents = async ({ cursor, limit, filters }: EventRequest) => {
    const asked = (event: Emitted) => filters.some((filter) => matches(event, filter));
    const events = this.events.filter((event) => event.id > cursor && asked(event)).slice(0, limit);
    const end = `${(BigInt(this.ledger + 1) << 32n) - 1n}`.padStart(19, "0") + "-4294967295";
    return { events, cursor: events.length === limit ? events.at(-1)!.id : end, latestLedger: this.ledger };
  };
}

class Memory implements WatchStore {
  payments: WatchedPayment[] = [];
  saved: string | null = null;
  state = () => (this.saved === null ? null : (JSON.parse(this.saved) as WatchState));
  eventsFrom = (ledger: number) => new Set(this.payments.filter((payment) => payment.ledger >= ledger).map(({ event }) => event));
  append(added: WatchedPayment[]) {
    this.payments.push(...added);
  }
  save(state: WatchState) {
    this.saved = JSON.stringify(state);
  }
  lines = () => this.payments.map(({ id, token, amount, via }) => `${id} ${token === A ? "A" : "B"} ${amount} ${via}`).sort();
}

interface World {
  network: Network;
  store: Memory;
}

/** `step` runs before and after everything that leaves the process. */
function optionsFor({ network, store }: World, step: () => void = () => undefined): WatchOptions {
  const around = <T>(action: () => T): T => {
    step();
    const result = action();
    step();
    return result;
  };
  const server = {
    getHealth: async () => ({ oldestLedger: network.oldest, latestLedger: network.ledger }),
    getEvents: async (request: EventRequest) => around(() => network.getEvents(request)),
  };
  const pool = new RpcPool(["https://rpc.example"], { timeoutMs: 1, concurrency: 1, retries: 0, backoffMs: 0 }, { connect: () => server as unknown as Server });
  const sweeper: Sweeper = {
    balance: async (deposit, token) => around(() => ({ amount: network.balances.get(`${deposit}/${token}`) ?? 0n, ledger: network.ledger })),
    sweep: async (token, to) => around(() => network.sweep(token, to)),
  };
  const guarded: WatchStore = {
    state: store.state,
    eventsFrom: store.eventsFrom,
    append: (payments) => around(() => store.append(payments)),
    save: (state) => around(() => store.save(state)),
  };
  return { pool, passphrase, list, contracts, store: guarded, sweeper, retryMs: 0 };
}

const newWorld = (): World => ({ network: new Network(), store: new Memory() });
async function rounds(watcher: Watcher, count = 3) {
  for (let round = 0; round < count; round++) {
    await watcher.read();
    await watcher.sweep();
  }
}

describe("three customers, two tokens and a process that is killed", () => {
  const firstPayments = (network: Network) => {
    network.toDeposit(ONE, A, 10n);
    network.viaTwin(TWO, 20n);
    network.direct(THREE, 30n);
  };
  const paymentsWhileItIsDown = (network: Network) => {
    network.toDeposit(ONE, A, 1n);
    network.toDeposit(TWO, B, 2n);
    network.viaRouter(THREE, 3n);
  };

  /** Returns false once `at` is beyond the last step, so the process was not killed. */
  async function killedAt(at: number, world: World): Promise<boolean> {
    let steps = 0;
    const step = () => {
      if (++steps >= at) throw new Error("killed");
    };
    try {
      const watcher = await Watcher.open(optionsFor(world, step), START);
      firstPayments(world.network);
      await rounds(watcher);
    } catch {
      return true;
    }
    return steps >= at;
  }

  it("counts each payment once and misses none, whichever step was the last", async () => {
    let at = 1;
    for (; ; at++) {
      const world = newWorld();
      const killed = await killedAt(at, world);
      if (world.network.events.length === 0) firstPayments(world.network);
      paymentsWhileItIsDown(world.network);
      await rounds(await Watcher.open(optionsFor(world), world.store.saved === null ? START : undefined));

      const { store, network } = world;
      const swept = store.payments.filter(({ id, token }) => id === ONE && token === A);
      // Money that waits at one address is moved in one go, so the first customer has one line or two.
      expect(swept.reduce((sum, { amount }) => sum + BigInt(amount), 0n), `killed at step ${at}`).toBe(11n);
      expect(store.lines().filter((line) => !line.startsWith(`${ONE} `)), `killed at step ${at}`).toEqual(
        [`${THREE} A 3 routed`, `${THREE} B 30 transfer`, `${TWO} A 20 twin`, `${TWO} B 2 credited`].sort(),
      );
      expect(new Set(store.payments.map(({ event }) => event)).size).toBe(store.payments.length);
      expect(network.waiting()).toEqual([]);
      expect(store.state()!.owed).toEqual([]);
      if (!killed) break;
    }
    expect(at).toBeGreaterThan(20);
  });
});

describe("Watcher", () => {
  it("empties an address that was paid before the first start", async () => {
    const world = newWorld();
    world.network.toDeposit(TWO, A, 7n);
    await rounds(await Watcher.open(optionsFor(world)));
    expect(world.store.lines()).toEqual([`${TWO} A 7 credited`]);
  });

  it("looks at the address of a customer who is added later", async () => {
    const world = newWorld();
    const before = { ...optionsFor(world), list: { ...list, customers: [ONE] } };
    const watcher = await Watcher.open(before);
    world.network.toDeposit(TWO, A, 7n);
    await rounds(watcher);
    expect(world.store.lines()).toEqual([]);
    await rounds(await Watcher.open(optionsFor(world)));
    expect(world.store.lines()).toEqual([`${TWO} A 7 credited`]);
  });

  it("writes a payment with an id that is not in the list, and says so", async () => {
    const world = newWorld();
    const watcher = await Watcher.open(optionsFor(world));
    world.network.direct("99", 5n);
    world.network.direct(ONE, 6n);
    await rounds(watcher, 1);
    expect(world.store.payments.map(({ id, listed }) => [id, listed])).toEqual([["99", false], [ONE, true]]);
  });

  it("counts a sweep that somebody else sent, once", async () => {
    const world = newWorld();
    const watcher = await Watcher.open(optionsFor(world));
    world.network.toDeposit(ONE, A, 7n);
    await watcher.read();
    world.network.sweep(A, encodeMuxed(list.receiver, ONE));
    await rounds(watcher);
    expect(world.store.lines()).toEqual([`${ONE} A 7 credited`]);
    expect(world.store.state()!.owed).toEqual([]);
  });

  it("tries a sweep that failed again, and goes on with the others", async () => {
    const world = newWorld();
    const options = optionsFor(world);
    const problems: string[] = [];
    let failures = 1;
    const sweeper: Sweeper = {
      ...options.sweeper,
      sweep: (token, to) => (failures-- > 0 ? Promise.reject(new Error("busy")) : options.sweeper.sweep(token, to)),
    };
    const watcher = await Watcher.open({ ...options, sweeper, onProblem: (message) => problems.push(message) });
    world.network.toDeposit(ONE, A, 7n);
    world.network.toDeposit(TWO, A, 8n);
    await rounds(watcher, 1);
    expect(world.network.waiting()).toHaveLength(1);
    await rounds(watcher);
    expect(problems).toEqual([expect.stringMatching(/deposit address of 1 .*busy/)]);
    expect(world.store.lines()).toEqual([`${ONE} A 7 credited`, `${TWO} A 8 credited`]);
  });

  it("waits before it tries again", async () => {
    const world = newWorld();
    const options = optionsFor(world);
    let asked = 0;
    const sweeper: Sweeper = { ...options.sweeper, sweep: () => (asked++, Promise.reject(new Error("busy"))) };
    const watcher = await Watcher.open({ ...options, sweeper, retryMs: 60_000 });
    world.network.toDeposit(ONE, A, 7n);
    await rounds(watcher, 4);
    expect(asked).toBe(1);
  });

  it("does not believe an empty balance from an endpoint that is behind", async () => {
    const world = newWorld();
    const options = optionsFor(world);
    let behind = true;
    const sweeper: Sweeper = {
      ...options.sweeper,
      balance: (deposit, token) => (behind ? Promise.resolve({ amount: 0n, ledger: START }) : options.sweeper.balance(deposit, token)),
    };
    const watcher = await Watcher.open({ ...options, sweeper });
    world.network.toDeposit(ONE, A, 7n);
    await rounds(watcher);
    behind = false;
    await rounds(watcher);
    expect(world.store.lines()).toEqual([`${ONE} A 7 credited`]);
  });

  it("reads every page", async () => {
    const world = newWorld();
    const watcher = await Watcher.open(optionsFor(world));
    for (let payment = 0; payment < 250; payment++) world.network.direct(ONE, 1n);
    await rounds(watcher, 1);
    expect(world.store.payments).toHaveLength(250);
  });

  it("counts once what it saved before it was killed, also in the middle of a ledger", async () => {
    const world = newWorld();
    const options = optionsFor(world);
    const watcher = await Watcher.open(options);
    // One ledger with more payments than a page. The second page is saved, but not that it was read.
    for (let payment = 0; payment < 150; payment++) {
      world.network.direct(ONE, 1n);
      world.network.ledger--;
    }
    world.network.ledger++;
    const { save } = options.store;
    options.store.save = (state) => {
      if (world.store.payments.length > 100) throw new Error("killed");
      save(state);
    };
    await expect(watcher.read()).rejects.toThrow("killed");
    expect(world.store.payments).toHaveLength(150);
    await rounds(await Watcher.open(optionsFor(world)), 1);
    expect(world.store.payments).toHaveLength(150);
  });

  it("refuses to go on when the endpoint no longer has the events in between", async () => {
    const world = newWorld();
    await Watcher.open(optionsFor(world));
    world.network.ledger = 5000;
    world.network.oldest = 4000;
    await expect(Watcher.open(optionsFor(world))).rejects.toThrow("payments since ledger 100 could be missing");
  });

  it("refuses the folder of another receiver, a second start and a ledger to come", async () => {
    const world = newWorld();
    await expect(Watcher.open(optionsFor(world), START + 1)).rejects.toThrow("does not exist yet");
    await Watcher.open(optionsFor(world));
    await expect(Watcher.open(optionsFor(world), START)).rejects.toThrow("goes on from where it stopped");
    const other = { ...optionsFor(world), list: { ...list, receiver: PAYER } };
    await expect(Watcher.open(other)).rejects.toThrow("belongs to");
  });
});

describe("watch", () => {
  it("asks again when no endpoint answers, and ends when it is stopped", async () => {
    const world = newWorld();
    const options = optionsFor(world);
    const problems: string[] = [];
    const watcher = await Watcher.open(options);
    world.network.direct(ONE, 5n);
    const working = world.network.getEvents;
    world.network.getEvents = () => Promise.reject(new Error("offline"));
    const stop = new AbortController();
    let pauses = 0;
    const pause = async () => {
      world.network.getEvents = working;
      if (++pauses === 2) stop.abort();
    };
    await watch(watcher, pause, stop.signal, (message) => problems.push(message));
    expect(problems).toEqual([expect.stringContaining("offline")]);
    expect(world.store.lines()).toEqual([`${ONE} B 5 transfer`]);
  });

  it("ends with an error that asking again would not solve", async () => {
    const world = newWorld();
    const options = optionsFor(world);
    const watcher = await Watcher.open(options);
    options.store.save = () => {
      throw new Error("disk full");
    };
    // Without the error, it would ask again until it is stopped.
    const stop = new AbortController();
    const pause = async () => stop.abort();
    await expect(watch(watcher, pause, stop.signal, () => undefined)).rejects.toThrow("disk full");
  });
});

it("cappedSigner signs up to the limit and nothing above it", async () => {
  const signed: string[] = [];
  const signer = { address: Keypair.random().publicKey(), seconds: 1, sign: async (transaction: Transaction) => (signed.push(transaction.fee), transaction) };
  const capped = cappedSigner(signer, { inclusionFee: 10, maxFee: 500 });
  expect(capped.inclusionFee).toBe(10);
  await capped.sign({ fee: "500" } as Transaction);
  expect(() => capped.sign({ fee: "501" } as Transaction)).toThrow(/501 stroops, above the limit of 500/);
  expect(signed).toEqual(["500"]);
});

describe("readWatchList", () => {
  it("takes a list", () => expect(readWatchList(list)).toEqual(list));

  it.each<[string, object, string]>([
    ["a receiver with an id", { receiver: deployment.demo.to }, "G or C address"],
    ["no token", { tokens: [] }, "1 to 5"],
    ["six tokens", { tokens: Array(6).fill(A) }, "1 to 5"],
    ["an account as a token", { tokens: [PAYER] }, "C address"],
    ["no customer", { customers: [] }, "at least one"],
    ["a customer that is a JSON number", { customers: [1042] }, "in quotes"],
    ["a number that does not fit", { customers: ["18446744073709551616"] }, "64-bit"],
    ["a customer twice, also with a zero in front", { customers: ["7", "07"] }, "twice"],
    ["a token twice", { tokens: [A, A] }, "twice"],
  ])("refuses %s", (_name, change, message) => {
    expect(() => readWatchList({ ...list, ...change })).toThrow(message);
  });

  it("refuses something else", () => expect(() => readWatchList(null)).toThrow(WatchError));
});
