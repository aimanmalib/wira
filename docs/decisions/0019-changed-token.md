# 0019. The sample token after the change

- Status: accepted
- Date: 2026-12-30

## Context

The atlas tells token teams that their token refuses an id. It should also show that the change is small and what it does
to existing callers.

## Decision

- **`sample-muxed-token` is `sample-legacy-token` with one change**: `transfer` takes `to: MuxedAddress`. Only its name,
  symbol and events differ besides.
- **A payment without an id emits the same event as before**, a plain amount. With an id, the data is a map with `amount`
  and `to_muxed_id`. SEP-41 allows both. A single form with an optional id would also do, but it would change the event of
  every payment for the indexers that already read this token.
- **Both tokens are measured with the function behind `wira check`**, from one payer. The saved answers are in
  `fixtures/testnet`, `wira verify --offline` replays them, and the README table is written from them.
- **The first token, the router and the recipient keep their addresses.** `deploy:testnet -- --only` replaces one contract,
  and only with the key that deployed the others, because `deployments/testnet.json` names one deployer.
- **Rust is pinned to 1.100.1**, the version recorded in the published builds. With it, the three older builds came out
  with the same hashes again.

## Consequences

- Every indexer of such a token has to read both forms of the event.
- The token shows a change. It is not a template: no allowances, no burn, open minting, no audit.
- A run of `compare:testnet -- --record` replaces the saved answers, so `docs/onchain.md` and the README table have to
  follow.
