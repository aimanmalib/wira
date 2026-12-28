# Wira

Which Stellar tokens can be paid to a muxed address (M or W), measured on mainnet.

Built for Stellar Hacks: Full Orbit, 14 to 29 December 2026. Work in progress.

## Check a token

Needs Node 22.12 or later. No key, account or funds: transfers are simulated, never submitted.

```sh
npm ci && npm run build
./wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN
./wira verify --offline
```

`check` measures one token on mainnet. `verify --offline` derives the records in `fixtures/` again from their
recorded RPC answers. How a verdict is reached: [docs/decisions](docs/decisions).

## Contracts

`contracts/router` pays an M or W address in a token that refuses one. The token goes from the payer straight to the
base address, and a `routed` event carries the id and the amount that arrived. The router never holds the money.
`sample-legacy-token` (a mock) and `omnibus-demo` exist for the testnet demo. All three run on testnet, not on mainnet.
Addresses and transactions: [docs/onchain.md](docs/onchain.md). Design: [docs/decisions/0004-contracts.md](docs/decisions/0004-contracts.md).

```sh
npm run demo:testnet
cd contracts && cargo test
```

`demo:testnet` makes a new test account and pays one W address twice: the mock token through the router, after the
direct transfer is refused, and XLM directly. Then `examples/receiver-indexer.ts` credits both payments to the same id.

## Built during the hackathon

The idea and a few feasibility simulations came before 14 December and are not in this repository.
Every line of code and every number here is produced during the event. Two things are not original
event work and are labelled when they land: the web app skeleton comes from my own Next.js template,
and the community files (code of conduct, issue templates) are copied from another of my repositories.

## License

Apache-2.0. See LICENSE.
