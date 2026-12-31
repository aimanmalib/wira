import { answerAddress, labelledFirst, type AddressAnswer, type Route, type Routes } from "@wira/core";
import { loadAddressSources } from "@wira/core/address-files";
import tested from "../../../atlas/routes.json" with { type: "json" };
import testnet from "../../../deployments/testnet.json" with { type: "json" };
import { atlas, rows } from "./atlas";
import { config } from "./rpc-pools";
import { site } from "./site";
import { displaySymbol } from "./token-name";

export const routes = tested as Routes;

const ways = new Map(routes.tokens.map(({ contract, route }) => [contract, route]));

/** The way that worked in the test, or null for a token that is not in it, such as a Stellar Asset Contract. */
export const wayOf = (contract: string): Route | null => ways.get(contract) ?? null;

export interface ExampleAnswer {
  contract: string;
  name: string;
  answer: AddressAnswer;
}

/** The question that is answered before a visitor types anything. */
export const example = { to: config.networks[atlas.network]!.probe.account, id: atlas.probe.id };

/** The answer for each tested token, from the function behind /api/address. Read once, while the site is built from `apps/web`. */
export function exampleAnswers(root = `${/* turbopackIgnore: true */ process.cwd()}/../..`): ExampleAnswer[] {
  const sources = loadAddressSources(root);
  return labelledFirst(rows(atlas, atlas.sample.custom)).map(({ contract, symbol }) => ({
    contract,
    name: displaySymbol(symbol),
    answer: answerAddress(sources, { token: contract, ...example, network: atlas.network }),
  }));
}

/** Tokens that name the customer when an M or W address is paid, and with the contracts of this repository in the test. */
export function reach({ totals }: Routes) {
  return { total: totals.tokens, today: totals.direct, withWira: totals.direct + totals.deposit + totals.router };
}

/** A payment link that works today: a test token on testnet, to an account of this project. */
export const payExample = { token: testnet.sample_token.contract, to: testnet.deployer, ...site.pay.example };
