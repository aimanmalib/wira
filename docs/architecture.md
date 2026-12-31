# Architecture

```mermaid
flowchart TD
  RPC[Public Stellar RPC endpoints] --> D[discover: count transfer events]
  RPC --> S[spec: read the transfer signature]
  RPC --> M[holders and simulate: paired transfers]
  D --> E[Saved evidence]
  S --> E
  M --> E
  E --> C[classify: a pure function]
  C --> A[atlas/mainnet.json]
  C --> CLI[wira check]
  C --> API[site: /api/check]
  R[atlas/routes.json and deployments] --> ANS[wira address, site: /api/address]
  A --> SITE[site: table]
  A --> F[docs/findings.md]
  RPC --> T[demand: count deposit tags]
  T --> SITE
  T2[router demo: four steps on testnet] --> SITE
  T2 --> DEMO[npm run demo:testnet]
  T3[deposit address on testnet: compute, pay, sweep] --> SITE
  T3 --> DEMO2[npm run demo:deposit]
  T4[twin of a token on testnet: open, pay] --> DEMO3[npm run demo:twin]
  RPC --> W[wira watch: read payments, call sweep on testnet]
  W --> L[payments.jsonl of the recipient]
  G[GitHub search: new repositories that name these addresses] --> SITE
```

| Part | Role |
|---|---|
| `packages/core` | All logic. `rpc.ts` spreads requests over endpoints, `measure.ts` collects evidence for a token, `classify.ts` decides, `stats.ts` makes the totals, `builds.ts` groups tokens by code, `router-demo.ts` runs the router on testnet, `deposit-address.ts` computes a deposit address without a node, `deposit-demo.ts` runs one on testnet, `twin-address.ts` and `twin-demo.ts` do the same for the twin of a token, `address-answer.ts` says which address a customer should pay, `payment.ts` pays one customer from an account that signs somewhere else, `supply.ts` reads what each token says about its supply |
| `packages/cli` | The `wira` command, the figures check and `npm run judge`. `onchain-claims.ts` compares `deployments/claims.json` with what testnet answers |
| `apps/web` | A Next.js site: which address to pay for each token, the atlas, a page and a badge for each token, a payment link for each customer (`app/pay`), and a page about the [API](api.md). The table comes from files at build time, the check, the address and the testnet runs call the same functions as the commands. The payment link runs `payment.ts` in the browser and the wallet signs |
| `contracts/router` | `pay` moves a token from payer to base address and publishes the id |
| `contracts/deposit-factory`, `contracts/deposit` | A plain address for each customer id, and the call that empties it to the base address and publishes the id |
| `contracts/twin-factory`, `contracts/twin` | A second contract for a token: the same balances, and a `transfer` that names the customer id. The factory gives each token one, at an address that follows from the token |
| `contracts/fork` | A test of these contracts on the code and balances of the mainnet tokens. It writes `atlas/routes.json`, the source of [routes.md](routes.md) |
| `contracts/sample-legacy-token`, `contracts/sample-muxed-token` | A mock token that refuses W, and the same token after the change that lets it take W and name the id |
| `contracts/omnibus-demo` | An address to receive at |
| `scripts/wallet` | Drives the released wallet in a browser: its send screen, and a payment link |
| `scripts/testnet` | Deploy and demo on testnet |
| `scripts/release` | Packs the `wira` command with its measurements into one file, and runs that file from an empty folder |
| `examples` | Two programs that use the API, and a list of customers for `wira watch` |

Two rules hold it together:

- **Evidence first.** A live check saves parsed RPC answers and derives the record from them. The same function derives it
  again offline, so a reader can repeat the reasoning without a network.
- **One record for a token.** `wira check --json`, the atlas and `/api/check` return the same fields, described
  in [schema](schema). `wira address --json` and `/api/address` call one function too.

The router and the measurement do not depend on each other. Reasons are in [decisions](decisions).
