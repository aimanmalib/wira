# Changelog

## 1.1.0 (2027-01-01)

- `wira try <token>` pays one unit of a real mainnet token to a customer in each way, in one simulation on a public node that also creates
  the contracts of this repository. `wira try --all` runs the 35 custom tokens and compares them with `atlas/routes.json`. `npm run judge` runs it.
- `docs/contracts.md` lists each function, event and error of the five contracts, with who signs and Stellar CLI commands that ran on
  testnet. `npm run demo:contracts` runs them again.
- The site shows who needs this and answers six questions before the tools and the list. The list starts with five rows on each
  screen, and one button shows the others. The first screen says what a visitor gets.
- On a wide screen three long parts of the site are folded under their titles: what a wallet does today, how the router works, and
  the router run on testnet. A link to one opens it.
- `npm run demand:exchanges` also counts the payments whose sender paid for two or more customers of the same exchange.
- The atlas covers each custom token that moved in the last 100,000 ledgers, instead of the 10 most active, and eight
  Stellar Asset Contracts instead of three.
- Contracts that are passed over are listed with their transfers and what their `transfer` declares. The atlas file got
  `schema` 2.
- `wira demand` counts how many of the latest XLM and USDC transfers carry a deposit tag (memo or muxed id). The result is
  in `docs/demand.md`, in the README and on the site.
- The first screen pays on testnet with a customer number that the visitor types. `POST /api/demo/deposit`
  takes that number as `?id=`. The panel that answers for one token comes after it.
- `npm run demand:exchanges` counts how many of the latest payments into exchange addresses carry a memo or a muxed id, at one
  ledger, and `-- --check` repeats the count. The result is `atlas/exchanges.json`, in `docs/demand.md` and in the README.
- `npm run judge` also asks testnet about each contract and transaction that these texts name, with one line for each claim.
  `npm run judge:claims` does only that. The claims are in `deployments/claims.json`.
- `npm run demand:fan-in` counts how many different payers share one address when they pay in one of the 35 custom tokens, how
  many of those payments carry an id, and how many exchange addresses received one. It also looks up who opened the account with
  the most payers, and a sample of 40 of those payers. `-- --check` repeats the saved count and the lookups.
- The README and the site say who needs this, with one thing to do for each reader. `npm run demand:github` counts the
  public repositories created since 14 December whose README names a muxed or W address.
- Tokens are also grouped by build, which is the contract code they run: `./wira stats --json`, `docs/findings.md`, and a
  "By token / By build" switch on the site.
- The README opens with the question, a wallet that refuses the customer number and then pays, and what happens to a payment today and in the test of the contracts, and one timed command for each
  claim. It gives the event dates up to the extended deadline, 1 January 2027.
- `POST /api/demo/router` and a button on the site run the router demo on testnet: a payment to a W address is refused,
  then arrives through the router. `npm run demo:testnet` runs the same code.
- `GET /api/check` and `GET /api/atlas.json` can be called from a page on any site. Each answer has a `schema` number and a
  JSON Schema in `docs/schema/`. `docs/api.md` and the API page of the site describe both, with an example for wallets.
- A token that refuses the test address is measured with a payment to an address that moved it before. This turns most
  "spec only" verdicts into simulated ones. The record names the address in `to`, `wira check` takes `--recipient`, and the
  numbers go up: `schema` 3 for the atlas, `schema` 2 for `/api/check`.
- `docs/examples.md` explains one token for each result step by step, with values that `npm run readme:examples` takes from the
  saved evidence, and the README shows how a verdict is reached in a diagram.
- `stellar wira …` runs the tool as a plugin of the Stellar CLI, from a clone with `node_modules/.bin` on the `PATH`.
- `npm run pack:cli` makes one file that holds the command, the packages it uses and the atlas, for use without a clone. It is tested
  from an empty folder. `npm run gate` does this too.
- `docs/api.md` shows what the live site answered.
- Two buttons on the site run `wira try` on mainnet in a simulation: one token of four, or all 35 while the signs fill in. They need no wallet,
  and nothing is signed or sent. `GET /api/try` and `GET /api/try/all` give the same answers in JSON.
- A second sample token on testnet shows the change for token teams: `transfer` takes a `MuxedAddress` and its event names
  the id. `npm run compare:testnet` measures the token before and after it. `docs/examples.md` holds the result.
- A guide for token teams, `docs/fix.md` and the page `/fix`: the change line by line, what it means for existing callers,
  and how to test it before and after. The diff is taken from the source of the two sample tokens.
- `npm run demo:wallet` drives the send screen of Varial 5.55.0 on testnet. It refused the sample token to an M address, paid a
  deposit address, and could not pay the twin of the token. `docs/wallets.md` shows the run, and `wira verify --offline` checks it.
- Payment links: `/pay?token=…&to=…&id=…` shows one customer the recipient, the number, the address to pay and its QR code. On testnet a
  button asks the wallet Varial to sign the payment, also through a twin, and the page reads the number from the event. The answer
  panel gives the link. `npm run demo:pay-page` pays one with the released wallet.
- The second sample token calls its destination `to_muxed`, the name that Varial looks for, and is deployed again. The guide and `/fix`
  say why, and `npm run demo:wallet-fixed` pays it to an M address from the send screen of the wallet. `wira check --wasm` prints
  the name of the parameter and what the wallet does with it.
- `npm run compare:wallet` puts the rule of a wallet next to the measurement of each custom token: the wallet looks at the
  name of a parameter. The result is `docs/wallets.md`, and a section of the site.
- `npm run demand:custom` reads the real transfers of the custom tokens again and counts the ids in them.
- Two contracts give each customer id a plain address of its own, for tokens that refuse the id or drop it: `deposit-factory`
  computes the address and empties it, and `deposit` can only send to the base address. The factory is on testnet.
- `depositAddress` in `@wira/core` computes that address without a node. `npm run demo:deposit` pays one twice on testnet and has
  a third account empty it. `findDeposits` in `@wira/core` also credits these deposits.
- `wira watch` is a process for the recipient on testnet: it empties the deposit addresses of a list of customers and writes each payment
  to a ledger, also after it was killed. `npm run demo:watch` kills it in the middle of six payments. The code that reads payments
  moved from `examples/receiver-indexer.ts` to `@wira/core`.
- `npm run fork` tests the router and the deposit addresses on the code and balances of each custom token of the atlas. The result
  is `atlas/routes.json` and `docs/routes.md`.
- Two contracts let a plain `transfer` keep the id: `twin` shows the balances of one token, moves the token straight from the
  payer to the recipient and names the id, and `twin-factory` opens one for each token. `npm run fork` tests them on the mainnet
  tokens too, and pays from another holder when the saved one has spent its balance. The factory and one twin are on testnet.
- `twinAddress` in `@wira/core` computes the address of a twin without a node. `npm run demo:twin` pays through one on testnet, and
  `findDeposits` credits the payment, only for a twin of a factory that the recipient named.
- `wira address` and `GET /api/address` have a field `twin`: the contract, the M or W address and, for an account, the G address with a
  memo. On mainnet it says that the twin is not there yet, and gives no address.
- The first screen shows both ways for a token that loses the id: the twin, for an app that calls contracts, and a plain address for each customer.
  For a token that refuses a new plain address it shows the twin alone. `GET /api/healthz` answers in JSON.
- `npm run supply` asks each custom token of the atlas for its supply. The result is `atlas/supply.json` and `docs/supply.md`, and the
  site shows it for each token. Tokens with a public label come first in the table, and the others say that they have none.
- `wira address --token … --to … --id …` and `GET /api/address` say which address one customer should pay, and why. They give an address only
  for a way that was tested with this token, on a network that has the contract. `examples/address-for-customer.ts` uses the API.
- `wira check --wasm <file>` reads a contract build that is not deployed yet and says whether its `transfer` takes M and W
  addresses, by its spec alone. It needs no network, and exits with 0 for yes, 1 for no and 2 for a file it cannot judge.
- `npm run deploy:testnet -- --only <contract>` replaces one contract. `contracts/rust-toolchain.toml` pins the Rust version.
- The atlas on the site can be searched by code, contract or project, filtered by result and ordered. Each token has a page
  of its own, `/token/<contract>`, with both results, the payments behind them, and a button that measures it again.
- `GET /badge/<contract>.svg` is a badge with the result of the last scan, for the README of a token.
- The GitHub action `wira-check` measures a token in a workflow and fails the job on the verdicts you name. `wira check`
  takes `--fail-on` for any other CI.
- The site opens with an answer: pick a token, and the address to give a customer is there with its reason. Two rows of signs
  compare the tokens that name the customer today with those that do in the test of the contracts. The table of the atlas shows
  the way for each token.
- `POST /api/demo/deposit` and a second button pay a deposit address on testnet twice and have a third account empty it. Both
  buttons share one queue and one limit.
- Below that, the site shows the census, one sign for each token, and a payment in SolvBTC that is already open: it
  succeeds to a plain address and fails with an id. "Measure again now" repeats it on mainnet. Phones get a full menu.
- `check:numbers` fails when the atlas leaves out a token that moved, and compares the words of the film with the atlas
  they were written from.
- The packages carry the version of this file. `axios`, which the Stellar SDK brings along, is raised from 1.20.0 to 1.22.0
  for two published advisories, and `npm audit` reports none.
- The encoder for M and W addresses is compared with a second one, written from SEP-23, on 1,000 random ids of each kind.
- The site has dark colours. They follow the device, and a button in the header switches them.
- On a phone the home page is a third of its former height: details are folded under their titles, and the list starts with the
  labelled and the busiest tokens. The search still finds every token.
- The film can be played on the home page. YouTube is contacted only after a press.
- A check on the site shows how long it has been running. When it fails, the earlier result stays and the check can be
  tried once more.
- A new demo film: what a memo does for an exchange, the answer of the 35 tokens, Varial 5.55.0 refusing a numbered address
  and paying the address of customer 1042 on testnet, the pay page, and one run of `./wira try --all`, a simulation on mainnet.

## 1.0.1 (2026-12-29)

- README: the comparison with soroindex now names its new filter by SEP-41 version.
- The site is built from this version. The page, the atlas and the contracts are the same as in 1.0.0.

## 1.0.0 (2026-12-29)

- `wira check`, `verify`, `scan`, `stats` and `address`.
- The first atlas: ten custom tokens and three Stellar Asset Contracts on mainnet, with evidence.
- Router, sample token (mock) and demo recipient on testnet, with a repeatable demo.
- The site: atlas, live check and testnet evidence on one page.
- `npm run judge`: one command that checks the project from a clean clone.
- `check:numbers` also compares how many verdicts come from simulation and how many from the spec.
- The demo film, 67 seconds, with its words and captions in `video/`.
