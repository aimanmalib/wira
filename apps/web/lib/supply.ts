import { supplyText, type Supply } from "@wira/core";
import saved from "../../../atlas/supply.json" with { type: "json" };

export const supplies = saved as Supply;

const byContract = new Map(supplies.tokens.map((token) => [token.contract, { text: supplyText(token), ledger: token.ledger }]));

/** What the token reported, or undefined for one that was not asked, such as a Stellar Asset Contract. */
export const supplyOf = (contract: string) => byContract.get(contract);
