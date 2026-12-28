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

`check` measures one token on mainnet. `verify --offline` derives the records in `fixtures/` and `atlas/` again from
their recorded RPC answers. How a verdict is reached: [docs/decisions](docs/decisions).

## Atlas

At ledger 66239543 (2026-12-28), 7 of the 10 most active custom tokens on Stellar mainnet could not be paid to a muxed
address (M or W): 3 confirmed by simulation, 4 by the contract spec alone. The sampled tokens that refuse both emitted
98.8% of the custom-token transfers counted.

The table is in [docs/findings.md](docs/findings.md), the data in [atlas/mainnet.json](atlas/mainnet.json), and how the
tokens were chosen in [docs/decisions/0006-atlas-sample.md](docs/decisions/0006-atlas-sample.md).

```sh
./wira verify --sample 5    # measure five random rows again
./wira scan                 # count, choose and measure again; replaces atlas/, takes one to two minutes
npm run findings            # write docs/findings.md from the atlas
npm run check:numbers       # compare the figures in the texts with the atlas
```

## Site

One page with the atlas, a live check and the testnet evidence. It needs no key or database.

```sh
npm run build:web
npm start --workspace @wira/web        # http://localhost:3000
npm run e2e --workspace @wira/web      # iPhone 13 (WebKit) and 1440 px (Chromium); npx playwright install first
```

`GET /api/check?token=C…` returns the same record as `./wira check --json`, plus `checked_at` and `cache`. The text is in
`apps/web/messages/en.json`, the colours and sizes in `apps/web/design/tokens.json`, the limits of the check under `web`
in `wira.config.json`. Design: [docs/decisions/0007-site.md](docs/decisions/0007-site.md).

It runs at [wira.sasateguh.com](https://wira.sasateguh.com). To run the same image yourself:

```sh
docker build -t wira-web . && docker run --rm -p 3000:3000 wira-web
```

`deploy/` is how that address is updated: [docs/decisions/0008-hosting.md](docs/decisions/0008-hosting.md).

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
event work: `apps/web`, `Dockerfile` and `deploy/` started from my own Next.js template, of which the build setup,
`proxy.ts`, `scripts/og.mjs`, the deploy script and the idea of generated design tokens remain, and the community files (code of conduct, issue templates), once they land,
are copied from another of my repositories.

## License

Apache-2.0. See LICENSE.
