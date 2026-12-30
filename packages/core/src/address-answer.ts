import type { TokenRecord } from "./atlas.js";
import { depositAddress } from "./deposit-address.js";
import { twinWorks, type Route, type Routes, type TokenRoute } from "./routes.js";
import { AddressError, encodeMuxed, parseAddress, parseMuxedId, type AddressKind } from "./strkey.js";
import { twinAddress } from "./twin-address.js";

/** Version of the answer, described in docs/schema/address.schema.json. It goes up when a field changes. */
export const ADDRESS_SCHEMA = 1;

export interface AddressQuestion {
  /** The token contract. */
  token: string;
  /** The G or C address that should hold the money. */
  to: string;
  /** The customer, an unsigned 64-bit integer. */
  id: string;
  network: string;
}

export interface AddressEvidence {
  /** `test`: `npm run fork`. `simulation`: the atlas or a measurement like it. `payment`: transactions on the network. */
  kind: "test" | "simulation" | "payment";
  /** File in this repository. */
  file: string;
  ledger: number | null;
  tx: string[];
}

/** A contract call that is part of the way: `pay` instead of a transfer, or `sweep` after it. */
export interface AddressCall {
  contract: string;
  function: "pay" | "sweep";
  /** Those that follow from the question. `pay` also takes `from` and `amount`. */
  args: { token: string; to: string };
}

/**
 * The second way: `transfer` of the token's twin, which moves the token itself and names the id. An app that
 * calls contracts makes the call. Each address is null while the twin factory is not on the network.
 */
export interface AddressTwin {
  /** Opens the twin: anyone calls `open(token)`, and nothing happens when it is open already. */
  factory: string | null;
  /** The twin: the contract to call `transfer` of. Not an address to pay. */
  contract: string | null;
  /** M or W address to pay through the twin, and never with the token itself. */
  address: string | null;
  /** For a G recipient: the same payment in an app that turns a memo into the id of an M address. */
  memo: { address: string; memo: string } | null;
  reason: string;
  evidence: AddressEvidence;
}

/** Which address one customer should pay. `wira address --json` and `GET /api/address` both give exactly this. */
export interface AddressAnswer {
  schema: typeof ADDRESS_SCHEMA;
  route: Route | "not_measured";
  /** What the customer can pay with a normal transfer, or null when there is no such address. */
  address: string | null;
  network: string;
  reason: string;
  evidence: AddressEvidence | null;
  call: AddressCall | null;
  /** Null when no payment through a twin was shown to work for this token. */
  twin: AddressTwin | null;
}

export type AddressFailure = "invalid_token" | "invalid_to" | "invalid_id" | "unknown_network";

export class AddressQuestionError extends AddressError {
  constructor(readonly code: AddressFailure, message: string) {
    super(message);
  }
}

/** `deployments/<network>.json`, as far as the answer needs it. */
export interface NetworkDeployment {
  network: string;
  router?: { contract: string; wasm_hash: string };
  deposit_factory?: { contract: string; wasm_hash: string; deposit_wasm_hash: string };
  twin_factory?: { contract: string; wasm_hash: string; twin_wasm_hash: string };
  sample_token?: { contract: string };
  sample_muxed_token?: { contract: string };
  comparison?: { pay_tx: string };
  deposit_demo?: { payments: { pay_tx: string; sweep_tx: string; pay_ledger: number }[] };
  sample_twin?: { contract: string; token: string; open_tx: string };
  twin_demo?: { pay_tx: string; pay_ledger: number };
}

/** What this repository knows about one network. */
export interface AddressNetwork {
  passphrase: string;
  /** Null when nothing of this repository is deployed there. */
  deployment: NetworkDeployment | null;
  deploymentFile: string;
  /** Null when `npm run fork` did not test this network. */
  routes: Routes | null;
  routesFile: string;
  /** Hashes of the builds that the test ran. */
  builds: Routes["wasm"];
  measured: { record: TokenRecord; file: string }[];
}
export type AddressSources = ReadonlyMap<string, AddressNetwork>;

interface Proven {
  route: Route;
  evidence: AddressEvidence;
  tested?: TokenRoute;
}

/**
 * The answer to "which address should this customer pay?".
 *
 * Money sent to a wrong address is lost, so an address is given only when the way was proven for this token and the
 * contract behind it is on this network, in the build that was tested. A token without a proof is `not_measured`.
 */
export function answerAddress(sources: AddressSources, question: AddressQuestion): AddressAnswer {
  const { token, to, network } = question;
  const known = sources.get(network);
  if (!known) throw new AddressQuestionError("unknown_network", `Unknown network "${network}". Known: ${[...sources.keys()].join(", ")}`);
  const id = readId(question.id);
  if (kindOf(token) !== "C") throw new AddressQuestionError("invalid_token", `A token contract starts with C, got "${token}"`);
  const base = kindOf(to);
  if (base !== "G" && base !== "C") throw new AddressQuestionError("invalid_to", `The recipient must be a G or C address, got "${to}"`);
  const { deployment, passphrase, builds } = known;
  const twins = deployment?.twin_factory?.contract;
  const own = [deployment?.router?.contract, deployment?.deposit_factory?.contract, twins, twins && twinAddress(passphrase, twins, token)];
  if (to === token || own.includes(to)) {
    throw new AddressQuestionError("invalid_to", `The recipient cannot be the token or a contract of Wira, got "${to}"`);
  }

  const muxed = encodeMuxed(to, id);
  const kind = base === "G" ? "M" : "W";
  const twin = twinOf(known, question, muxed, base === "G" ? { address: to, memo: String(id) } : null);
  const answer = (proven: Proven | null, reason: string, address: string | null = null, call: AddressCall | null = null): AddressAnswer => ({
    schema: ADDRESS_SCHEMA,
    route: proven?.route ?? "not_measured",
    address,
    network,
    reason,
    evidence: proven?.evidence ?? null,
    call,
    twin,
  });

  const proven = provenRoute(known, token);
  if (proven === null) return answer(null, `This token was not tested, so there is no address to give. ${howToMeasure(token, network)}`);
  const lost = `This token does not keep the id of ${kind === "M" ? "an M" : "a W"} address.`;
  const missing = `but the contract is not on ${network}, so there is no address to give.`;
  switch (proven.route) {
    case "direct": {
      const reason = `The token names the id of this ${kind} address in its event. The customer pays it with a normal transfer.`;
      if (kind === "W") return answer(proven, reason, muxed);
      // The payments behind a way went to a W address. An M address was measured on its own.
      const measured = known.measured.find(({ record }) => record.contract === token);
      if (measured?.record.verdict.m !== "tags_id") {
        return answer(null, `Only a W address was tested for this token, so there is no M address to give. ${howToMeasure(token, network)}`);
      }
      const { record, file } = measured;
      return answer({ ...proven, evidence: { kind: "simulation", file, ledger: record.ledger, tx: [] } }, reason, muxed);
    }
    case "deposit": {
      const factory = testedBuild(deployment, builds, "deposit_factory");
      if (factory === null) return answer(proven, `${lost} A plain address for each customer worked in a test, ${missing}`);
      return answer(
        proven,
        `${lost} The customer pays this plain address, which belongs to this id only, with a normal transfer. After that anyone can call sweep, which moves the money to the recipient and names the id.`,
        depositAddress(passphrase, factory, to, id),
        { contract: factory, function: "sweep", args: { token, to: muxed } },
      );
    }
    case "router": {
      const router = testedBuild(deployment, builds, "router");
      if (router === null) return answer(proven, `${lost} It also refuses a new plain address. A payment through the router worked in a test, ${missing}`);
      return answer(
        proven,
        `${lost} It also refuses a new plain address. The payer calls pay of the router instead of a transfer. Never send the token to the router itself.`,
        null,
        { contract: router, function: "pay", args: { token, to: muxed } },
      );
    }
    case "none": {
      const plain = proven.tested?.plain;
      const reason = plain && !plain.arrived ? `Not even a payment without an id arrived: ${plain.error}.` : "Each payment failed or lost the id.";
      return answer(proven, `No way to pay an id worked for this token in the test. ${reason}`);
    }
  }
}

/** The way that was shown to work: by the test on this network, or by a recorded payment of a sample token. */
function provenRoute({ routes, routesFile, deployment, deploymentFile: file }: AddressNetwork, token: string): Proven | null {
  if (routes) {
    const tested = routes.tokens.find(({ contract }) => contract === token);
    if (!tested) return null;
    return { route: tested.route, evidence: { kind: "test", file: routesFile, ledger: routes.ledger, tx: [] }, tested };
  }
  const { sample_token, sample_muxed_token, comparison, deposit_demo } = deployment ?? {};
  const swept = deposit_demo?.payments[0];
  if (swept && token === sample_token?.contract) {
    return { route: "deposit", evidence: { kind: "payment", file, ledger: swept.pay_ledger, tx: [swept.pay_tx, swept.sweep_tx] } };
  }
  if (comparison && token === sample_muxed_token?.contract) {
    return { route: "direct", evidence: { kind: "payment", file, ledger: null, tx: [comparison.pay_tx] } };
  }
  return null;
}

/** The way through the twin, when it was shown to work: by the test, or by the recorded payment of the sample token. */
function twinOf(known: AddressNetwork, { token, network }: AddressQuestion, muxed: string, memo: AddressTwin["memo"]): AddressTwin | null {
  const { routes, routesFile, deployment, deploymentFile, builds, passphrase } = known;
  let evidence: AddressEvidence;
  if (routes) {
    const tested = routes.tokens.find(({ contract }) => contract === token);
    if (!tested || !twinWorks(tested)) return null;
    evidence = { kind: "test", file: routesFile, ledger: routes.ledger, tx: [] };
  } else {
    const { sample_twin, twin_demo } = deployment ?? {};
    if (!twin_demo || sample_twin?.token !== token) return null;
    evidence = { kind: "payment", file: deploymentFile, ledger: twin_demo.pay_ledger, tx: [sample_twin.open_tx, twin_demo.pay_tx] };
  }
  const factory = testedBuild(deployment, builds, "twin_factory");
  if (factory === null) {
    const reason = `A payment through the twin of this token named the id in a test. The twin is not on ${network} yet, so there is no address to give.`;
    return { factory: null, contract: null, address: null, memo: null, reason, evidence };
  }
  return {
    factory,
    contract: twinAddress(passphrase, factory, token),
    address: muxed,
    memo,
    reason: "The customer pays this address with a transfer of the twin, not of the token. The token itself moves straight to the recipient, and the event of the twin names the id. If the twin is not open yet, anyone can open it with open(token) of the factory.",
    evidence,
  };
}

/** The deployed contract, or null when it is missing or runs another build than the one tested on the mainnet tokens. */
function testedBuild(deployment: NetworkDeployment | null, builds: Routes["wasm"], part: "router" | "deposit_factory" | "twin_factory"): string | null {
  const deployed = deployment?.[part];
  if (!deployed || deployed.wasm_hash !== builds[part]) return null;
  if ("deposit_wasm_hash" in deployed && deployed.deposit_wasm_hash !== builds.deposit) return null;
  if ("twin_wasm_hash" in deployed && deployed.twin_wasm_hash !== builds.twin) return null;
  return deployed.contract;
}

function howToMeasure(token: string, network: string): string {
  return `Measure what it does with an id: ./wira check ${token} --network ${network}`;
}

function readId(id: string): bigint {
  try {
    return parseMuxedId(id);
  } catch (error) {
    throw new AddressQuestionError("invalid_id", (error as Error).message);
  }
}

function kindOf(address: string): AddressKind | null {
  try {
    return parseAddress(address).kind;
  } catch (error) {
    if (error instanceof AddressError) return null;
    throw error;
  }
}
