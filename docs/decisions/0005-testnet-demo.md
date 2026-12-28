# 0005. The testnet deployment and demo

- Status: accepted
- Date: 2026-12-29

## Decision

- **The scripts use only `@stellar/stellar-sdk`.** Running the demo needs Node and nothing else: no Stellar CLI, no Rust.
  `scripts/` and `examples/` are compiled to `dist/` with the packages, because Node 22.12 cannot run TypeScript itself.
- **The builds in `fixtures/own-wasm` are deployed as they are.** The demo first checks that the code hashes on testnet
  are still the listed ones.
- **Every run has a new payer key and a random 64-bit id.** The payer key stays in memory. A random id keeps the runs of
  different people apart on the shared demo recipient, and is usually too large for a JavaScript number, so a lost digit
  would show.
- **The refused payment is only simulated.** The network never accepts it, so there is no transaction to link to.
- **The deploy script extends the contracts to 120 days.** The demo recipient got only about 7 days at creation, and
  nothing in the demo calls it, so nothing else would extend it.
- **The recipient believes only what it lists.** `examples/receiver-indexer.ts` takes `transfer` events from accepted
  token contracts and `routed` events from one router address. Any contract can emit events of the same shape.

## Consequences

- The deployer key has no rights over the contracts. Losing it changes nothing.
- XLM and mock tokens paid to the demo recipient stay there.
- After a testnet reset the addresses in `docs/onchain.md` stop working. `deployments/testnet-evidence/` still holds the
  recorded answers, and `npm run deploy:testnet` makes a new set.
