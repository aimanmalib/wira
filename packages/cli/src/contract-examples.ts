/** The Stellar CLI commands in `docs/contracts.md`. `npm run demo:contracts` runs the same text on testnet. */
import { depositAddress, encodeMuxed } from "@wira/core";

/** Alias of the test key in the Stellar CLI. The commands name the key and never hold it. */
export const KEY = "wira-reader";
/** A customer number of its own, so that the payments of other pages and visitors are not in the amounts. */
export const CUSTOMER = "2027";

export interface ContractExample {
  /** Section of the page, which is the name of the crate in `contracts/`. */
  contract: string;
  title: string;
  command: string;
}

export interface ExampleAddresses {
  passphrase: string;
  recipient: string;
  factory: string;
  twinFactory: string;
  twin: string;
  router: string;
  token: string;
}

/** The variables that every command below uses. None is called TOKEN, because secret scanners take a value after that word for a key. */
export function exampleVariables(at: ExampleAddresses): string {
  return [
    "export STELLAR_NETWORK=testnet",
    `export STELLAR_ACCOUNT=${KEY}    # the name of the key that signs and pays the fees`,
    `CUSTOMER=${encodeMuxed(at.recipient, CUSTOMER)}    # customer ${CUSTOMER} of the recipient`,
    `RECIPIENT=${at.recipient}`,
    `FACTORY=${at.factory}`,
    `DEPOSIT=${depositAddress(at.passphrase, at.factory, at.recipient, CUSTOMER)}`,
    `TWIN_FACTORY=${at.twinFactory}`,
    `TWIN=${at.twin}`,
    `ROUTER=${at.router}`,
    `WMOCK=${at.token}    # a mock token whose transfer refuses an M or W address`,
  ].join("\n");
}

/** A new key with test XLM from friendbot, and 6 WMOCK. */
export const PREPARE = [
  `stellar keys generate ${KEY} --network testnet --fund`,
  `stellar contract invoke --id "$WMOCK" -- mint --to ${KEY} --amount 60000000`,
].join("\n");

const invoke = (id: string, call: string) => `stellar contract invoke --id "$${id}" -- ${call}`;

/** In the order in which they run. Amounts are in the smallest unit: 15000000 is 1.5 WMOCK. */
export const EXAMPLES: ContractExample[] = [
  { contract: "deposit-factory", title: "The address to show to the customer. Nothing is sent", command: invoke("FACTORY", 'address_of --to "$CUSTOMER"') },
  { contract: "deposit-factory", title: "The customer pays it with a plain transfer of the token", command: invoke("WMOCK", `transfer --from ${KEY} --to "$DEPOSIT" --amount 15000000`) },
  { contract: "deposit-factory", title: "Anyone moves the money on, and the id is published", command: invoke("FACTORY", 'sweep --token "$WMOCK" --to "$CUSTOMER"') },
  { contract: "deposit", title: "The interface of the contract that `sweep` deployed there", command: 'stellar contract info interface --id "$DEPOSIT"' },
  { contract: "twin-factory", title: "The address of the twin of a token. Nothing is sent", command: invoke("TWIN_FACTORY", 'twin_of --token "$WMOCK"') },
  { contract: "twin-factory", title: "Open it. This one is open already, so nothing is sent and the answer is its address", command: invoke("TWIN_FACTORY", 'open --token "$WMOCK"') },
  { contract: "twin", title: "The token behind the twin", command: invoke("TWIN", "token") },
  { contract: "twin", title: "Its name, with the mark", command: invoke("TWIN", "name") },
  { contract: "twin", title: "Its symbol", command: invoke("TWIN", "symbol") },
  { contract: "twin", title: "Its decimals", command: invoke("TWIN", "decimals") },
  { contract: "twin", title: "The payer's balance, which is the one in the token", command: invoke("TWIN", `balance --id ${KEY}`) },
  { contract: "twin", title: "Pay the customer number", command: invoke("TWIN", `transfer --from ${KEY} --to_muxed "$CUSTOMER" --amount 15000000`) },
  { contract: "router", title: "Pay the customer number", command: invoke("ROUTER", `pay --token "$WMOCK" --from ${KEY} --to "$CUSTOMER" --amount 15000000`) },
];

/** What one command printed, in `deployments/contract-calls/calls.json`. */
export interface RecordedCall {
  command: string;
  /** Standard output: the return value. */
  output: string;
  /** Hash of the transaction, or null when the command only read. */
  tx: string | null;
}

export interface RecordedCalls {
  recorded_at: string;
  cli: string;
  /** Public key behind the alias. The key itself was in a temporary folder. */
  payer: string;
  mint_tx: string;
  calls: RecordedCall[];
}
