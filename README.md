<p align="center"><img src="https://raw.githubusercontent.com/aimanmalib/wira/main/brand/logo-512.png" width="112" height="112" alt="Wira logo"></p>

<h1 align="center">Wira</h1>

<p align="center"><a href="https://github.com/aimanmalib/wira/actions/workflows/ci.yml"><img src="https://github.com/aimanmalib/wira/actions/workflows/ci.yml/badge.svg" alt="CI"></a> <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache--2.0-13211f" alt="Licence: Apache-2.0"></a></p>

<p align="center"><b>Which address should your customer pay on Stellar?</b><br>
Wira measures how each token treats a customer id, and tells you which kind of address works for it.<br>
<a href="https://wira.sasateguh.com"><b>live demo</b></a> · <a href="https://youtu.be/75iHJkT5HsI">▶︎ video, 78 s</a> · <a href="#how-to-run">how to run</a> · <a href="#who-needs-this">who needs it</a> · <a href="docs/findings.md">findings</a> · <a href="docs/onchain.md">on-chain references</a> · <a href="docs/limits.md">limits</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

On Stellar mainnet, 5 of the 35 custom tokens that moved lately name the customer when you pay a deposit address with an id
inside. With Wira 33 of the 35 do, in a test on the real token code.

![The first screen of the Wira site: which address should your customer pay? XAUM is chosen, and the answer is an M address with the customer id marked. Two rows of signs show 5 of the 35 custom tokens today, and 33 of the 35 with Wira, tested, not sent](docs/images/site.png)

| A payment with a customer id, 35 custom tokens | To an M or W address, today | With Wira, tested |
|---|---|---|
| It arrives and the event names the customer | **5** | **33** |
| It arrives and the id is gone | 13 | 0 |
| The payment fails | 16 | 2 |
| Not confirmed | 1 | 0 |

An exchange or wallet often takes deposits from many customers at one address. A muxed address (M or W) holds that address and
the id of one customer, and the token decides whether the id arrives.

The tokens are the custom ones that moved on mainnet in the last 100,000 ledgers. The first column was measured on mainnet. The
second is a test: the contracts in this repository ran against the real code and balances of each token, with the payer's
signature assumed, and nothing was sent. For the 2 that fail, a plain payment failed too. The contracts are on testnet only and
are not audited.

## Check each claim

The quickest check needs no install: [wira.sasateguh.com](https://wira.sasateguh.com) gives the answer for each token, and
"Run it on testnet" pays a deposit address there without a wallet. For the commands, run `npm ci && npm run judge` once in a
clone. That took 85 seconds, and its last line starts with `PASS`.

| Claim | Command | Took | Needs |
|---|---|---|---|
| 5 of the 35 tokens keep the id | `./wira verify --offline` | 1 s | Node 22.12 |
| The list still holds on mainnet, for five random tokens | `./wira verify --sample 5` | 3 s | Node, network |
| A plain deposit address names the customer | `npm run demo:deposit` | 33 s | Node, network |
| A plain transfer of a token's twin names the customer | `npm run demo:twin` | 26 s | Node, network |
| 33 of the 35 reach the right customer, in the test | `npm run fork` | 6 min 54 s | Rust, network |
| A wallet's rule and the tokens differ for 13 of the 35 | `npm run compare:wallet` | 1 s | Node |
| The figures in these texts come from the saved measurements | `npm run check:numbers` | 1 s | Node |

Each time is one run on 30 December 2026, from a clean copy on a machine with 2 CPUs. `npm run fork` includes the Rust build. It
reads mainnet as it is now, so its count can move. The saved run is [docs/routes.md](docs/routes.md).

[More checks](#more-checks) are below.
Contract ids and transactions are in [docs/onchain.md](docs/onchain.md). What is mocked or unfinished is in
[docs/limits.md](docs/limits.md).

Built for Stellar Hacks: Full Orbit, 14 December 2026 to 1 January 2027.

## How it picks an address

Protocol 30 lets one contract receive at any number of W addresses, one for each customer. The Ideas tab of this event asks
for it: "One contract, a million deposit addresses." The [Protocol 30
guide](https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide) also gives the limit: "a function declared with a
plain Address rejects a W address, and one declared with MuxedAddress accepts both." Some tokens accept the payment and leave
the id out of the event. A token payment is a contract call, and Stellar
[does not allow a memo there](https://developers.stellar.org/docs/build/guides/transactions/send-and-receive-c-accounts), so
the address has to say who paid. You cannot tell from the name or symbol of a token which way works, so Wira tests each one:

1. **The token keeps the id (5 tokens).** Give out the W or M address. Nothing else is needed.
2. **The token refuses the id or drops it (21 tokens).** Give each customer [a plain contract address](#the-deposit-address)
   made from your address and the id. It is the same for each later deposit, and it can be paid before anything exists there.
   One call then moves the money to you and names the id in an event.
3. **The token accepts approved addresses only (7 tokens).** A new address would be refused, so the customer pays with
   [the twin](#the-twin-of-a-token) of the token. The money goes straight to your approved address, and an event names the id.

In the test the twin works for each of these 33 tokens. For software that calls contracts itself there is also a router,
and `wira address` lists the third group as `router`.

For the other 2 tokens no payment worked. Each token with its way: [docs/routes.md](docs/routes.md). To ask for one customer:

```sh
./wira address --token CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN --to CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5 --id 42
```

This one answers `deposit` and offers a twin, both without an address, because the factories are not on mainnet. The same
question is open to any site at [`/api/address`](docs/api.md).

## Findings

At ledger 66255376 (2026-12-29), 16 of the 35 custom tokens that moved on Stellar mainnet in the last 100,000 ledgers could
not be paid to a muxed address (M or W): 15 confirmed by simulation, 1 by the contract spec alone. The tokens that refuse
both emitted 99.1% of the custom-token transfers counted.

The 35 custom tokens run on 18 builds of contract code. The 3 busiest builds emitted 98.9% of the custom-token transfers
counted, and each of them refuses both M and W: SolvBTC and xSolvBTC (Solv Protocol); eurSAFO, SAFO, gbpSAFO and chfSAFO
(Spiko); EUTBL, USTBL and UKTBL (Spiko). 10 of the 13 tokens that drop the id share one build. The names come from the
public labels of tokens in each build; the same code does not prove the same publisher.

Most of the tokens are small: 22 of the 35 had fewer than 10 transfers, and the table shows the number for each. Two other
contracts moved and are listed apart, because their `transfer` is not the one of a fungible token.

![The top of the atlas: the custom tokens with a public label first, each with its supply, its transfers and a verdict for W and M addresses](docs/images/atlas.png)

This is a compatibility note. A token that takes only plain addresses works as designed, and
accepting an id is a choice of each token team. Full table: [docs/findings.md](docs/findings.md). Data:
[atlas/mainnet.json](atlas/mainnet.json).

## How to run

Needs Node 22.12 or later and nothing else: no key, account, funds, Docker or Rust. There are no environment variables.

```sh
npm ci && npm run judge
```

`judge` builds the tools, runs the unit tests, derives the recorded verdicts again, compares the figures in these texts
with the atlas, measures three atlas tokens again on mainnet, and asks testnet about each contract and transaction in
[deployments/claims.json](deployments/claims.json). The last line starts with `PASS`. If no public endpoint answers, the two
network steps say `LIVE SKIPPED` and the offline steps still count. To name a mainnet endpoint, use
`npm run judge -- --rpc <url>`. Times from clean clones: [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md).

Then check any token:

```sh
./wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN
```

The same tool is a plugin for the [Stellar CLI](https://developers.stellar.org/docs/tools/cli), which finds it on your
`PATH`. From the clone, after `npm run judge` or `npm run build`:

```sh
export PATH="$PWD/node_modules/.bin:$PATH"
stellar wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN
```

I tried it with Stellar CLI 30.1.0. It is not published on npm, so it runs from a clone only.

A contract that is not deployed yet can be read from its build, without a network. This one is the sample token before the
change, so the command says that it refuses the address and exits with 1. The sample after the change gives 0:

```sh
./wira check --wasm fixtures/own-wasm/sample_legacy_token.wasm
```

It reads the declared type only. Whether the token keeps the id shows once it runs, for example on testnet.

To measure a token of your own on each push, add the action to a GitHub workflow. It fails the job when the token refuses
the address or drops the id:

```yaml
- uses: aimanmalib/wira/.github/actions/wira-check@v1.1.0
  with:
    token: C... # your token contract
    network: testnet
```

A README can show the result of the last scan, as here for SolvBTC:
[![muxed: rejects](https://wira.sasateguh.com/badge/CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN.svg)](https://wira.sasateguh.com/token/CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN)
The badge and the inputs of the action are described in [docs/api.md](docs/api.md#a-badge-for-your-token).

The mainnet endpoints are listed in [wira.config.json](wira.config.json). To run the site locally:

```sh
npm run build:web && npm start --workspace @wira/web    # http://localhost:3000
```

## More checks

Besides those [at the top](#check-each-claim):

| Claim | Command | What you should see |
|---|---|---|
| Three reference tokens refuse, tag and drop the id | `npm run judge` | SolvBTC `rejects`, XAUM `tags_id`, CPAL `drops_id` |
| The testnet contracts and transactions named here exist, and their events name these ids | `npm run judge:claims` | one line for each claim, with who answered, then `PASS` and the count |
| The tokens report this supply | `npm run supply` | the four supplies in [Who needs this](#who-needs-this), as they are now. It writes the new readings to `atlas/supply.json` |
| Three builds emit nearly all of these transfers | `./wira stats --json` | `builds`: each code hash with its tokens, transfers and verdicts |
| Transfers of XLM and USDC carry deposit tags | `./wira demand` | the share in the latest transfers now, in about half a minute |
| Many payers pay one account without an id | `npm run demand:fan-in -- --check` | the saved count again, at its own ledgers, in about a minute, while the endpoints keep them (seven days) |
| New repositories name these addresses | `npm run demand:github` | the two GitHub searches now; the numbers change from day to day |
| Any site can ask the API | `curl -sD - -o /dev/null https://wira.sasateguh.com/api/atlas.json` | `access-control-allow-origin: *` |
| The Stellar CLI finds the plugin | `stellar plugin ls`, with the `PATH` from [How to run](#how-to-run) | `wira` in the list |
| The change makes a token accept and name the id | `npm run compare:testnet` | the first sample token `rejects`, the second `tags_id`, then a payment credited to its id |
| The site pays a deposit address on testnet | `curl -N -X POST https://wira.sasateguh.com/api/demo/deposit` | one line for each step: `refused`, `address`, then `paid` and `credited` twice, with new transactions |
| The router pays a token that refuses W, and names the customer | `npm run demo:testnet` | the direct payment refused, then two payments credited to one id |
| A recipient can be killed and lose nothing | `npm run demo:watch` | six payments, a real process ended with SIGKILL and started again, then the ledger next to the balances |
| The site runs the router too | `curl -N -X POST https://wira.sasateguh.com/api/demo/router` | one line for each step: `refused`, then `routed` with a new transaction |
| The rules of the router and the sample tokens hold | `cd contracts && cargo test` | passing tests; needs Rust |
| The recorded testnet run took place | [docs/onchain.md](docs/onchain.md) | links to each transaction |

## Test results

The unit tests, the live run and the timing of clean clones on Node 22, 24 and 26 are recorded in
[docs/TEST-RESULTS.md](docs/TEST-RESULTS.md), with the command for each.

## On-chain references

Everything I deployed is on testnet. The mainnet tokens belong to other teams and were only simulated.

| Contract on testnet | Address |
|---|---|
| Deposit factory | [`CBXUO7TOTOESRBN6UKHAXXDDTFPDMFUI2CKX2EMP7F7H5ZJHQMWBKFOL`](https://stellar.expert/explorer/testnet/contract/CBXUO7TOTOESRBN6UKHAXXDDTFPDMFUI2CKX2EMP7F7H5ZJHQMWBKFOL) |
| Twin factory | [`CBMBKTEL4G4CDGBWEZ7HK2TPGTZAQSMDBZKIOJKG3S2DSW6JG77SYOMT`](https://stellar.expert/explorer/testnet/contract/CBMBKTEL4G4CDGBWEZ7HK2TPGTZAQSMDBZKIOJKG3S2DSW6JG77SYOMT) |
| Twin of the sample token | [`CBJSWLIZ2O26MWZ3CWIAKVS4RPKXTPZHYXIXBEDPABF2LB5C3X64TSDH`](https://stellar.expert/explorer/testnet/contract/CBJSWLIZ2O26MWZ3CWIAKVS4RPKXTPZHYXIXBEDPABF2LB5C3X64TSDH) |
| Router | [`CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G`](https://stellar.expert/explorer/testnet/contract/CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G) |
| Sample token (mock) | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) |
| Sample token after the change (mock) | [`CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W`](https://stellar.expert/explorer/testnet/contract/CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W) |
| Demo recipient | [`CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5`](https://stellar.expert/explorer/testnet/contract/CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5) |

A customer paid a deposit address in
[`d1dc3f47…b4ce137`](https://stellar.expert/explorer/testnet/tx/d1dc3f47fc2cbc1ee1a8a367c5ad4a7dca500cf7efcd3f7cc2f920697b4ce137), and
[`1745ae07…0cbeea`](https://stellar.expert/explorer/testnet/tx/1745ae07c24a5609d22b19e18642f33c69d05682b6e460adfd8cfb6bc30cbeea) moved the money to the recipient
and named the id. Another paid through the twin in
[`ed8af280…d57be63`](https://stellar.expert/explorer/testnet/tx/ed8af280283065c49f64948c1080a1a3b3340258798bf0c76061dea28d57be63).
The payment through the router is
[`efa8d7bd…3406a23`](https://stellar.expert/explorer/testnet/tx/efa8d7bd5829e6ab0bf5fa8315206f7b4ee0058dbda5ac8e607d6bdb53406a23).
The other hashes, with the recorded RPC answer for each, are in [docs/onchain.md](docs/onchain.md).

## How it works

A verdict rests on two kinds of evidence. The contract spec says which address type `transfer` declares. A pair of
simulations, equal except for the id, says what happens. The plain transfer is the control: if it fails too, the muxed
failure proves nothing.

![How a verdict is reached: read the spec, pay a plain address as the control, pay the same address with an id, then look for the id in the event](docs/images/verdict.svg)

This runs twice for each token: to a contract without and with an id (C and W), and to an account without and with an id
(G and M). If the spec declares a plain `Address` and the payment with an id still works, or the event names another id,
Wira gives no verdict and marks the token for review.

A token with an allow list refuses the usual test address, so Wira pays an address that moved the token before. Only when
that fails as well is the verdict marked "spec only". Method: [docs/method.md](docs/method.md). Parts and data flow:
[docs/architecture.md](docs/architecture.md).

### Worked examples

One token for each result, with the values from its saved evidence. Every payment is a simulation of the smallest unit on
mainnet, from an address that received the token before. `npm run readme:examples` writes this section.

**`SolvBTC` refuses the payment.** Ledger 66255356, payer `GCRSQGJO…DVNZ3E`, id `4815162342`.
All answers: [the evidence file](atlas/evidence/CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN.json).

| Step | Input | Answer |
|---|---|---|
| 1. Read the spec | `transfer(from: address, to: address, amount: i128)` | The destination is a plain `Address`, so an id should be refused |
| 2. Control: pay a contract | `CAS3J7GY…4XOWMA` | Works. Event data: `1` |
| 3. The same contract with the id | `WAS3J7GY…L43L2C` | Fails: `Error(WasmVm, InvalidAction)` |
| 4. Control: pay an account | `GAAZI4TC…OCCWN7` | Works. Event data: `1` |
| 5. The same account with the id | `MAAZI4TC…L42QWS` | Fails: `Error(WasmVm, InvalidAction)` |
| 6. Verdict | W `rejects`, M `rejects` | The payment works without the id and fails with it, and nothing else differs. So the id is what the token refuses. |

```sh
./wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN --holder GCRSQGJODU4HERIEJXVAXESW3W3RR2BT7AA65IYMTXECW64FZIDVNZ3E
```

**`XAUM` takes the payment and names the id.** Ledger 66255357, payer `CAXYSVTP…BCGGH4`, id `4815162342`.
All answers: [the evidence file](atlas/evidence/CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO.json).

| Step | Input | Answer |
|---|---|---|
| 1. Read the spec | `transfer(from: address, to_muxed: muxed_address, amount: i128)` | The destination is a `MuxedAddress`, so an id should be accepted. Whether it is kept, the spec cannot say |
| 2. Control: pay a contract | `CAS3J7GY…4XOWMA` | Works. Event data: `amount: 1, to_muxed_id: void` |
| 3. The same contract with the id | `WAS3J7GY…L43L2C` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| 4. Control: pay an account | `GAAZI4TC…OCCWN7` | Works. Event data: `amount: 1, to_muxed_id: void` |
| 5. The same account with the id | `MAAZI4TC…L42QWS` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| 6. Verdict | W `tags_id`, M `tags_id` | Both payments work, and the event of the second names the id that was sent. The recipient can credit the right customer. |

```sh
./wira check CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO --holder CAXYSVTPAU6JLPI7V6XJWLFWIYMFIHHFF7D7QCFH2YB2Z4BSI3BCGGH4
```

**`CPAL` takes the payment and drops the id.** Ledger 66255357, payer `CCS4AZ5O…FHOQMJ`, id `4815162342`.
All answers: [the evidence file](atlas/evidence/CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE.json).

| Step | Input | Answer |
|---|---|---|
| 1. Read the spec | `transfer(from: address, to: muxed_address, amount: i128)` | The destination is a `MuxedAddress`, so an id should be accepted. Whether it is kept, the spec cannot say |
| 2. Control: pay a contract | `CAS3J7GY…4XOWMA` | Works. Event data: `1` |
| 3. The same contract with the id | `WAS3J7GY…L43L2C` | Works. Event data: `1` |
| 4. Control: pay an account | `GAAZI4TC…OCCWN7` | Works. Event data: `1` |
| 5. The same account with the id | `MAAZI4TC…L42QWS` | Works. Event data: `1` |
| 6. Verdict | W `drops_id`, M `drops_id` | Both payments work, but the event of the second does not name the id. The money arrives and nothing says whose it is. |

```sh
./wira check CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE --holder CCS4AZ5ORM6VLLPJTJUFRNXWBMHOO3L5WHHRPL2ZMILE35ZDMQFHOQMJ
```

### What runs where

| Where | What runs there | Sends a transaction |
|---|---|---|
| Stellar mainnet | Reads of contract specs and events, and simulated transfers: `wira check`, `wira scan`, `wira verify` and the form on the site | Never |
| Stellar testnet | [The deposit factory, the twin factory with one twin, the router, two sample tokens and the demo recipient](docs/onchain.md), all deployed. `npm run demo:deposit`, `npm run demo:twin` and `npm run demo:testnet` pay through the first three. The two buttons on the site pay a deposit address and the router. `npm run compare:testnet` pays the changed token directly | Yes, with test keys and test funds |
| Your computer, no network | `./wira verify --offline` derives each verdict again from [atlas/evidence](atlas/evidence), with the same code as a live check | No |
| [wira.sasateguh.com](https://wira.sasateguh.com) | The atlas as measured at the ledger shown, a live check when you ask, payment links, and the testnet buttons | On testnet only |

### The deposit address

The factory has two functions. `address_of(to)` gives the plain address for an M or W address, and `sweep(token, to)` moves
what that address holds:

1. The address follows from the factory, the base address and the id. A server can compute it without a node.
2. The customer pays it with a normal transfer, from a wallet that sends to contract addresses. I [paid one from Varial](#what-a-wallet-does-today).
3. Anyone may call `sweep`. The first call deploys a small contract there. The money can only go to the base address.
4. The factory emits a `credited` event with the id and the amount that arrived.

On testnet the first `sweep` cost 0.0050719 XLM in fees and the next one 0.0006994 XLM. There is no administrator and no upgrade
path. Code: [contracts/deposit-factory/src/lib.rs](contracts/deposit-factory/src/lib.rs). Reasons and earlier work:
[decision 0026](docs/decisions/0026-deposit-addresses.md).

**`wira watch`** does the work of the recipient on testnet. It reads [a list of customers and tokens](examples/customers.json), looks for payments to
their deposit addresses, through a twin or the router, and straight to an M or W address, calls `sweep` itself, and writes one JSON line
for each arrival: event, id, token, amount. Kill it at any moment and start it again: it goes on from where it stopped, and counts nothing
twice. `npm run demo:watch` shows that with six payments. Reasons and limits: [decision 0041](docs/decisions/0041-watch.md).

```sh
WIRA_SWEEPER_SECRET=S... ./wira watch examples/customers.json --out ledger    # a testnet account that pays the fees
```

### The twin of a token

A twin is a second contract for one token. It holds nothing: its balances, symbol and decimals are those of the token.

1. Its address follows from the factory and the token, so anyone can compute it. Anyone can open it, once for each token.
2. The customer calls `transfer` of the twin, as for any token, with an M or W address as the recipient.
3. The twin calls the token's own `transfer`, from the customer straight to the base address.
4. It emits the standard `transfer` event with the id and the amount that arrived.

The recipient credits events only from a twin whose address its factory gives;
[packages/core/src/deposits.ts](packages/core/src/deposits.ts) shows how. There is no administrator, no allowance and no
upgrade path. The send screen of the wallet I tried [does not pay a twin](#what-a-wallet-does-today), so the call has to come from
an app that calls contracts. A [payment link](#a-payment-link-for-each-customer) makes it. Code: [contracts/twin/src/lib.rs](contracts/twin/src/lib.rs). Reasons:
[decision 0031](docs/decisions/0031-token-twin.md).

**The router** does the same for software that calls contracts itself, with one function, `pay(token, from, to, amount)`:
[contracts/router/src/lib.rs](contracts/router/src/lib.rs).

### A payment link for each customer

`/pay?token=…&to=…&id=…` on the site is a page for one customer. The answer panel gives the link. The page shows the whole
recipient, the number and the amount, then:

- the address to pay and its QR code, for a wallet that sends to such an address. This part needs no wallet in the browser;
- a button that asks Varial to sign the payment, also through a twin, on testnet. The page then reads the customer number from
  the event. [One such payment](https://stellar.expert/explorer/testnet/tx/611dcc6f927d34ecce4ed31e3c2d22c81c7b93cd6430726178221b03498e11e7).

Open [an example on testnet](https://wira.sasateguh.com/pay?token=CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL&to=GBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUMEJ&id=1042&amount=1.5):
a new account gets test tokens there. Reasons: [decision 0035](docs/decisions/0035-payment-link.md).

### Before and after the change

For a token team that can upgrade: two mock tokens on testnet, equal except for this change and their names. In the
second one, `transfer` takes `to_muxed: MuxedAddress`, and its event names the id when there is one. Both were measured by
the code behind `wira check`. `npm run readme:examples` writes this section from the saved answers.

|  | Before: `WMOCK` | After: `WMOCKM` |
| --- | --- | --- |
| Contract | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) | [`CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W`](https://stellar.expert/explorer/testnet/contract/CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W) |
| Source | [sample-legacy-token](contracts/sample-legacy-token/src/lib.rs) | [sample-muxed-token](contracts/sample-muxed-token/src/lib.rs) |
| Spec | `transfer(from: address, to: address, amount: i128)` | `transfer(from: address, to_muxed: muxed_address, amount: i128)` |
| Pay a contract | Works. Event data: `1` | Works. Event data: `1` |
| The same contract with an id | Fails: `Error(WasmVm, InvalidAction)` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| Pay an account | Works. Event data: `1` | Works. Event data: `1` |
| The same account with an id | Fails: `Error(WasmVm, InvalidAction)` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| Verdict | W `rejects`, M `rejects` | W `tags_id`, M `tags_id` |
| Ledger | 6537776 | 6537777 |
| All answers | [sample_token.json](fixtures/testnet/sample_token.json) | [sample_muxed_token.json](fixtures/testnet/sample_muxed_token.json) |

A payment without an id works as before, and the event it leaves is the same. `npm run compare:testnet` repeats both
measurements with a new test key, then sends a payment with an id straight to the second token. The change line by line,
what it means for existing callers and how to test it: [docs/fix.md](docs/fix.md).

## Who needs this

| Who | What to do |
|---|---|
| Exchanges and custodians | Ask `./wira address` or the [API](docs/api.md) which kind of address to give a customer before you offer deposits in a token. If an M or W address does not work, the answer names [the way that did in the test](docs/routes.md) |
| Wallets | Ask the [API](docs/api.md) or run `./wira check <contract> --json` before the payer signs. Warn when the payment would fail or arrive without its id |
| Token teams | Before you deploy, read the build with `./wira check --wasm <file>`. Measure a deployed contract with `./wira check <contract>`, or `stellar wira check <contract>`, or on each push with [the action](docs/api.md#a-check-in-your-workflow). If you can upgrade it, the change is one type, one name and one event field: the destination of `transfer` becomes `to_muxed: MuxedAddress`, and its event names the id. [Guide with the whole change](docs/fix.md) |
| Teams building deposit vaults on W addresses | A vault can only take in tokens that accept its address. Choose from those, or give each depositor [a plain address](#the-deposit-address), which is on testnet |

**Size.** Spiko is the largest platform for tokenised assets on Stellar: RWA.xyz showed $2.6B on 30 December 2026
([source](https://app.rwa.xyz/networks/stellar)). Its tokens in the atlas refuse a customer id. Between ledger 66270148
and ledger 66270150, the contracts reported a supply of 1,952,053,907.74 eurSAFO, 214,944,009.39 EUTBL, 161,377,824.88
SAFO and 272.97 SolvBTC. These are different currencies, so they cannot be added up. 8 of the 35 tokens have a label in
the public directory; the site lists those first and marks the others. Supply of each token:
[docs/supply.md](docs/supply.md).

**Exchanges.** On 2026-12-31, before ledger 66281156, 42 exchange addresses that ask for a memo had been paid in the
last 7 days. 5,311 of the 5,394 latest payments into them (98.5%) carried a memo or a muxed id. In 100,000 ledgers
none of the exchange addresses I read received one of the 35 tokens. Kraken
[says](https://support.kraken.com/articles/360000184543-what-is-the-memo-for-stellar-lumens-xlm-deposits-) that all its
accounts use a single Stellar address, and that it takes muxed addresses. 1,115 of the 1,121 latest payments into that
address (99.5%) carried a memo or a muxed id. Of the 36,650 transfers of the 35 custom tokens in the atlas, none carried
one. A custom token moves by contract call, which has no memo, so the id has to be in the address. Names, method and
limits: [docs/demand.md](docs/demand.md).

**Many payers, one account.** In the 100,000 ledgers before ledger 66281156, 1,146 different payers sent custom tokens to
one account, in 1,566 payments. None of those payments carried a customer id. I do not know whose account it is, or how
its owner tells the payers apart. `npm run demand:fan-in` counts again.

**New projects.** On 2026-12-29, GitHub searches found 232 public repositories created since 2026-12-14 with "muxed" and
"stellar" in the README, and 121 public repositories with "W address" and "stellar" in the README. A README that names
these addresses is not proof of a need, and one repository can be in both counts. The searches are linked in
[docs/demand.md](docs/demand.md), and `npm run demand:github` repeats them. The README of
[Muxflow](https://github.com/TS-mfon/muxflow/blob/b60bd7f1aabc5f64eb3e29e8060b367992f4deb9/README.md#L48), which
attributes payments by W address, puts the limit this way: "CAP-84 does not make every Soroban contract accept `W...`
destinations."

**Left out.** Two public projects that take payments keep custom tokens away from such addresses, and their READMEs say why:

- [Sluice](https://github.com/Lideeyah/sluice/blob/53de604f2ce35c19866050df2a7cf7585ea3e3fb/README.md?plain=1#L102): "A custom token cannot go to an address with an id, because custom tokens cannot be relied on to deliver it."
- [Kite](https://github.com/Kite-01/server/blob/e247c75872d5b630b7fc0c6cbc04a1d60f90e1ca/README.md?plain=1#L49): "`M…` addresses are only accepted for Stellar Asset Contract tokens, as a custom SEP-41 token may not support them."

These projects do not use Wira, and I have not contacted them.

### What a wallet does today

Varial (formerly Freighter) is the wallet built by the Stellar Development Foundation. On 30 December 2026 I installed
version 5.55.0 ([this build](https://github.com/stellar/freighter/releases/download/5.55.0-beta.0/build-5.55.0-beta.0.zip) from its GitHub releases) and used its send screen on testnet, for a customer with the number 1042. The [sample
token](docs/onchain.md) refuses such a number, as some tokens on mainnet do.

- **The token, to an M address.** The wallet stops and says: "This token does not support muxed address (M-) as a target destination."
- **The token, to the customer's [deposit address](docs/onchain.md#the-deposit-address).** [The wallet paid it](https://stellar.expert/explorer/testnet/tx/574e8c3179343afead87acce4886d36f6e32433fc6367e0f47e5658c85438414). Another account then moved the money on, and [that event](https://stellar.expert/explorer/testnet/tx/e797964d6afe465ee9f0e5968a7b67c07d577d4523f4a75fd39b4fddb4536d87) names the customer.
- **The token's twin.** This screen cannot pay it. The wallet takes the M address, and it turns a plain address with a memo into the same M address. Its server then [does not prepare a transfer that calls a second contract](https://github.com/stellar/freighter-backend/blob/bfd0074f291c4fa7202692c68435b5d07e222ea9/src/route/index.ts#L1490-L1492), which a twin has to do: "Transfer authorizes sub-invocations to another contract".
- **A token with the parameter `to_muxed`, to the same M address.** [The wallet paid it](https://stellar.expert/explorer/testnet/tx/d182039d702ab88ae2b9d3b14c6ea0778d9bc4fc4d2a2d331410f288d1f2cd78), and the event names the customer. This is the sample token after [the change for token teams](docs/fix.md).
- **The twin, from a [payment link](https://wira.sasateguh.com/pay).** The page prepares that call and the wallet signs it. [The payment](https://stellar.expert/explorer/testnet/tx/611dcc6f927d34ecce4ed31e3c2d22c81c7b93cd6430726178221b03498e11e7) went through the twin, and its event names the customer.

I also read the source of [the release](https://github.com/stellar/freighter/releases/tag/5.55.0), dated 22 December 2026, next to the measurements in this repository:

- **W addresses.** The send screen [blocks a W address for each custom token](https://github.com/stellar/freighter/blob/bad38ffc05714e10d5ea2298c2cec180337e25f2/extension/src/popup/components/send/SendAmount/index.tsx#L335-L344). [The change that added this](https://github.com/stellar/freighter/pull/3047) says "Only a SAC accepts `W`." In simulations, 18 of the 35 custom tokens accept one, and 5 of the 35 also keep the id.
- **M addresses and memos.** The wallet [looks for a parameter named `to_muxed`](https://github.com/stellar/freighter/blob/bad38ffc05714e10d5ea2298c2cec180337e25f2/extension/src/helpers/muxedAddress.ts#L51-L61). 12 of the 35 have one. 10 of the 12 leave the id out of the event, so the money arrives without a name. 3 tokens without that name do keep the id.
- **Plain contract addresses.** The wallet [accepts them as a destination](https://github.com/stellar/freighter/blob/bad38ffc05714e10d5ea2298c2cec180337e25f2/extension/src/popup/components/send/SendTo/index.tsx#L195-L203), and a Wira deposit address is one. The deposit addresses exist on testnet only.

A name in the interface cannot say what a contract does with the id. A simulation of the payment can.
`npm run compare:wallet` prints both for each token. Table: [docs/wallets.md](docs/wallets.md).

## What already exists

Checked on 29 December 2026. I found no published list of which mainnet tokens accept a muxed payment.

| Project | What it does | What Wira adds |
|---|---|---|
| [w-address-tour](https://github.com/kalepail/w-address-tour), [hilbert-hollow](https://github.com/stellar-experimental/hilbert-hollow) | Teach how W addresses work | Data about real tokens |
| [soroindex](https://github.com/Soroban-CII/soroindex) | Indexes contracts by the interfaces they match. Since 22 December a self-hosted index can list the tokens that declare `MuxedAddress` | A simulated payment beside the declared type, which shows the tokens that take the id and drop it, and published results for mainnet tokens |
| [sepcheck41](https://github.com/mxrtins01/sepcheck41), [soroban-guard](https://github.com/sorobanguard-dev/soroban-guard) | Test a token against SEP-41 | A verdict on the id, for tokens already on mainnet |
| [muxbook](https://github.com/muxbook/muxbook-contracts) | One contract holding funds for many customers, each with a W address | Its README notes that tokens with a plain `Address` reject W. Wira shows which, and routes around it |
| `stellar contract info interface` | Prints the interface of a contract | A verdict, and evidence from simulation |

## Limits: what is wired, what is mocked, what is not done

| Part | State |
|---|---|
| Atlas | Real mainnet measurements, taken once. It does not refresh by itself |
| `wira check` and the form on the site | Real, on public mainnet RPC endpoints when you ask |
| Deposit factory, twin factory and router | Real contracts on testnet. Not audited, not on mainnet |
| 33 of the 35 with Wira | A test on the real code and balances of each token. The signature of the payer is assumed. Not a payment |
| Token in the testnet demos | Mock, written so that something refuses W. No value |
| Token after the change | Mock on testnet, not audited. It shows the change, and is not a complete token to copy |
| Demo recipient | Only an address to receive at. It cannot send tokens on |
| The two buttons on the site that pay on testnet | Real testnet transactions, paid by test keys the server makes for each run |
| Payment link, `/pay` | Pays from your own Varial wallet, on testnet only. On mainnet it gives an address where the token keeps the id, and no button |

More, including what a verdict does not tell you: [docs/limits.md](docs/limits.md).

## Built during the hackathon

The idea and a few feasibility simulations came before 14 December and are not in this repository. The measurements
and the contracts were made during the event. Two things are not original event work:

- `apps/web`, `Dockerfile` and `deploy/` started from my own Next.js template. What remains of it: the build setup,
  `proxy.ts`, `scripts/og.mjs`, the deploy script and the idea of generated design tokens.
- `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md` and the files in `.github/` were adapted from another of my repositories.

## Documentation

[Method](docs/method.md) · [API](docs/api.md) · [Fix your token](docs/fix.md) · [Wallets](docs/wallets.md) · [Limits](docs/limits.md) · [Architecture](docs/architecture.md) ·
[Test results](docs/TEST-RESULTS.md) · [Findings](docs/findings.md) · [On-chain references](docs/onchain.md) ·
[Decisions](docs/decisions) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

Not affiliated with the Stellar Development Foundation or with any token listed. Each verdict is a measurement at the
ledger shown. Token teams can measure again with `./wira check <contract>`.

## License

Apache-2.0, see [LICENSE](LICENSE). Project labels and fonts have their own licences, listed in [NOTICE](NOTICE).
