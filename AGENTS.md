# Working in this repository

Wira measures which Stellar tokens can be paid to a muxed address (M or W). TypeScript workspaces plus Soroban contracts.

## Setup

Node 22.12 or later. No key, account, environment variable or Docker is needed.

```sh
npm ci
npm run build
```

## Commands

| Command | Network | Result |
|---|---|---|
| `npm run judge` | mainnet and testnet, last three steps only | last line starts with `PASS`; exit code 0 |
| `npm run judge:claims` | testnet RPC and Horizon | one line for each claim in `deployments/claims.json`; exit code 0 when all hold, 1 when one is refuted, 3 when nobody answered for one |
| `npm test` | none | unit tests; run `npm run build` first |
| `./wira verify --offline` | none | recorded verdicts derived again; exit code 0 |
| `npm run check:numbers` | none | figures in the texts compared with the atlas |
| `./wira stats --json` | none | totals, and the custom tokens grouped by the contract code they run |
| `npm run gate` | npm registry | all offline checks and the site build; ends with `GATE PASSED` |
| `npm run test:live` | mainnet RPC | three tokens, one for each kind of verdict |
| `./wira check <contract>` | mainnet RPC | verdict for W and M, 2 to 20 seconds |
| `./wira check <contract> --fail-on rejects,drops_id` | mainnet RPC | the same, with exit code 1 when a verdict is one of these |
| `./wira try <contract>` | mainnet RPC | one unit of a real token paid in each way, in one simulation that also creates the contracts of this repository; `--all` runs the custom tokens of the atlas and compares them with `atlas/routes.json`, under a minute |
| `./wira check --wasm <file>` | none | what a contract build declares, before it is deployed; exit code 0 when `transfer` takes M and W addresses, 1 when it refuses them. The line `parameter` says whether Varial offers a customer number for that name |
| `./wira address --token <contract> --to <G or C address> --id <id> --json` | none | which address this customer should pay, or `null` with the reason; add `--network testnet` for the sample tokens. `twin` in the answer is the way through the twin of the token |
| `stellar wira check <contract>` | mainnet RPC | the same command as a Stellar CLI plugin; needs `node_modules/.bin` on the `PATH` |
| `./wira demand` | mainnet RPC | share of the latest XLM and USDC transfers that carry a deposit tag, about 30 seconds |
| `npm run demand:exchanges` | public directory, Horizon | payments into exchange addresses that carry a memo or an id, about 30 seconds; `-- --check` repeats the saved count |
| `npm run demand:fan-in` | mainnet RPC | different payers for each address that the custom tokens went to, and who opened the account with the most, in about two minutes; `-- --check` repeats the saved count |
| `npm run demand:github` | GitHub search, no key | public repositories whose README names these addresses, under a minute |
| `npm run compare:wallet` | none | the rule of a wallet next to the measurement of each custom token |
| `npm run demand:custom` | mainnet RPC | ids in the real transfers of the custom tokens, over the ledgers of the atlas, about a minute |
| `npm run supply` | mainnet RPC | the supply that each custom token reports, under a minute; writes `atlas/supply.json` and `docs/supply.md` |
| `npm run demo:wallet -- --out <folder>` | testnet RPC, friendbot, Chromium (`npx playwright install chromium`) | the send screen of a real wallet refuses the sample token, pays a deposit address and cannot pay the twin, about three minutes |
| `npm run demo:twin` | testnet RPC, friendbot | a token refuses an M address, then a plain `transfer` of its twin names the id, under a minute |
| `npm run demo:testnet` | testnet RPC, friendbot | router demo with a new test key, about 30 seconds |
| `npm run compare:testnet` | testnet RPC, friendbot | the sample token before and after the change, about a minute |
| `npm run demo:deposit` | testnet RPC, friendbot | a deposit address, computed, paid twice and emptied twice by a third account, about a minute |
| `npm run demo:contracts` | testnet RPC, friendbot, the Stellar CLI on the `PATH` | the commands of `docs/contracts.md` run with a new test key and give the answers on the page, about a minute |
| `npm run demo:watch` | testnet RPC, friendbot | `wira watch` is killed in the middle of six payments and counts each once, about a minute |
| `curl -N -X POST "https://wira.sasateguh.com/api/demo/deposit?id=1042"` | the live site, testnet | the address of customer 1042 paid and emptied twice, one JSON line for each step; shares its limit with the next one |
| `curl -N -X POST https://wira.sasateguh.com/api/demo/router` | the live site, testnet | the same router payment, one JSON line for each step; a few runs an hour |
| `cd contracts && cargo test` | crates.io | contract tests; needs Rust |
| `npm run fork` | mainnet RPC, crates.io | the contracts on the code and balances of each custom token, in a local host; needs Rust, a few minutes. `WIRA_TOKEN=<contract>` runs one and saves nothing |

`wira` exits with 0 when done, 1 when a measurement differs, has a verdict named in `--fail-on`, or a `--wasm` build refuses the address, 2 for wrong input and 3 when no RPC endpoint answered.

## Layout

- `packages/core`: address codec, RPC pool, simulation, classification. `packages/cli`: the `wira` command.
- `apps/web`: the site. Its text is in `messages/en.json`.
- `contracts`: `router`, `deposit` and `deposit-factory` (a plain address for each customer id), `twin` and `twin-factory` (a second contract for a token, whose `transfer` keeps the id), `fork` (tests on mainnet tokens), `sample-legacy-token` (a mock), `sample-muxed-token` (the same mock after the change) and `omnibus-demo` (the demo recipient).
- `atlas`, `fixtures`: recorded measurements. `deployments`: testnet addresses and recorded transactions.
- `.github/actions/wira-check`: the GitHub action. It runs `./wira check` from its own checkout.
- `docs/schema`: JSON Schemas of the API answers and the atlas. A changed field needs a new `schema` number there and in the code.
- `docs/decisions`: why things are the way they are.

## Rules

- `npm run check:numbers` prints the table that opens the README when the one there is not what the atlas and
  `atlas/routes.json` give.
- `docs/examples.md`, with the worked examples and the table before and after the change, is written by `npm run readme:examples`, and
  so are the diff and the reports in `docs/fix.md`. The page `/fix` shows the same diff.
- `docs/findings.md` is generated by `npm run findings`, and `docs/demand.md` by `npm run demand`,
  `npm run demand:github`, `npm run demand:exchanges` and `npm run demand:fan-in`, which also write their counts to `atlas/`. Do not edit them. The
  README holds the generated sentences word for word.
- `docs/contracts.md`, the reference of the five contracts, is written by `npm run docs:contracts` from the builds, the Rust source and
  `deployments/contract-calls`. After a change to an example, `npm run demo:contracts -- --record` runs them all and writes both.
- `docs/wallets.md` is written by `npm run compare:wallet -- --save`.
- `atlas/routes.json` is written by `npm run fork`, and `docs/routes.md` from it by `npm run routes`. A text that gives the number
  of tokens reached has to say in the same sentence that it is a test.
- `atlas/supply.json` and `docs/supply.md` are written by `npm run supply`. Each reading has a later ledger than the atlas. The README holds
  the sentence that the command prints.
- Files under `atlas/` are written by `./wira scan`, which replaces the published measurement. `atlas/snapshots/` keeps
  the ones that the demo films quote.
- Figures in the files listed under `claims` in `wira.config.json` have to come from the atlas.
- Endpoints, limits and token lists belong in `wira.config.json`, not in code.
- Mainnet is only simulated. Nothing in this repository sends a mainnet transaction.
- Do not commit secret keys or the contract code of other teams.
