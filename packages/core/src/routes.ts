import type { Atlas } from "./stats.js";

/**
 * The simplest way to pay a customer id in one token.
 *
 * - `direct`: the M or W address itself
 * - `deposit`: the customer's own plain address, emptied by the deposit factory
 * - `router`: `pay` of the router contract, for a token that refuses a new address
 * - `none`: no payment of this token worked in the test
 */
export type Route = "direct" | "deposit" | "router" | "none";
export const ROUTES: Route[] = ["direct", "deposit", "router", "none"];

/** The builds of this repository that the test ran. */
export const ROUTE_BUILDS = ["router", "deposit", "deposit_factory", "twin", "twin_factory"] as const;

/** One payment of one unit in the test. */
export interface RouteOutcome {
  /** The balance of the recipient grew. */
  arrived: boolean;
  /** An event of the call holds the id. */
  named: boolean;
  error: string | null;
}

export interface TokenRoute {
  contract: string;
  symbol: string | null;
  route: Route;
  /** To the plain base address, as the control. */
  plain: RouteOutcome;
  /** To the W address. */
  muxed: RouteOutcome;
  deposit: RouteOutcome;
  router: RouteOutcome;
  /** `transfer` of the token's twin, to the same W address. */
  twin_w: RouteOutcome;
  /** `transfer` of the token's twin, to an M address. */
  twin_m: RouteOutcome;
}

/** `atlas/routes.json`, written by `npm run fork`. A test on the code and state of mainnet, not a record of payments. */
export interface Routes {
  network: string;
  /** Read after the atlas was measured, so it is a later one. */
  ledger: number;
  wasm: Record<(typeof ROUTE_BUILDS)[number], string>;
  totals: { tokens: number } & Record<Route, number>;
  tokens: TokenRoute[];
}

/** The payment arrived and its event names the customer. */
export const credited = ({ arrived, named }: RouteOutcome) => arrived && named;

/** The twin of this token names the customer for both kinds of muxed address. */
export const twinWorks = ({ twin_w, twin_m }: Pick<TokenRoute, "twin_w" | "twin_m">) => credited(twin_w) && credited(twin_m);

export function routeOf({ muxed, deposit, router }: Pick<TokenRoute, "muxed" | "deposit" | "router">): Route {
  if (credited(muxed)) return "direct";
  if (credited(deposit)) return "deposit";
  return credited(router) ? "router" : "none";
}

export function countRoutes(tokens: Pick<TokenRoute, "route">[]): Routes["totals"] {
  const count = (route: Route) => tokens.filter((token) => token.route === route).length;
  return { tokens: tokens.length, direct: count("direct"), deposit: count("deposit"), router: count("router"), none: count("none") };
}

/** What in the saved routes does not fit the atlas or the builds; empty when everything does. `sums` is `SHA256SUMS`. */
export function auditRoutes(routes: Routes, atlas: Atlas, sums: string): string[] {
  const problems: string[] = [];
  if (routes.network !== atlas.network) problems.push(`network ${routes.network}, atlas ${atlas.network}`);
  if (!(routes.ledger >= atlas.ledger)) problems.push(`ledger ${routes.ledger} is before the atlas`);
  const listed = sums.split("\n").map((line) => line.trim());
  for (const build of ROUTE_BUILDS) {
    if (!listed.includes(`${routes.wasm[build]}  ${build}.wasm`)) problems.push(`the test ran another build of ${build}.wasm`);
  }
  const custom = atlas.sample.custom;
  const tested = new Map(routes.tokens.map((token) => [token.contract, token]));
  if (tested.size !== routes.tokens.length) problems.push("a token is listed twice");
  for (const contract of tested.keys()) if (!custom.includes(contract)) problems.push(`${contract} is not a custom token of the atlas`);
  for (const contract of custom) {
    const token = tested.get(contract);
    const record = atlas.tokens.find((row) => row.contract === contract);
    if (!token || !record) {
      problems.push(`${contract} was not tested`);
      continue;
    }
    if (token.symbol !== record.symbol) problems.push(`${contract}: symbol ${token.symbol}, atlas ${record.symbol}`);
    if (token.route !== routeOf(token)) problems.push(`${contract}: route ${token.route} does not follow from its payments`);
    if (!token.twin_w || !token.twin_m) problems.push(`${contract} was not tested through its twin`);
    // The twin calls the token's own transfer to the same address, so it cannot do better than a plain payment.
    else if (token.twin_w.arrived && !token.plain.arrived) problems.push(`${contract}: the twin paid where a plain payment fails`);
    if (record.basis.w !== "simulation") continue;
    const { arrived, named } = token.muxed;
    const verdict = record.verdict.w;
    if (arrived !== (verdict !== "rejects") || named !== (verdict === "tags_id")) {
      problems.push(`${contract}: the payment to a W address does not fit the verdict ${verdict}`);
    }
  }
  const totals = countRoutes(routes.tokens);
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) {
    if (routes.totals[key] !== totals[key]) problems.push(`totals: ${key} is ${routes.totals[key]}, the tokens give ${totals[key]}`);
  }
  return problems;
}
