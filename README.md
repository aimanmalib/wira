<p align="center"><img src="https://raw.githubusercontent.com/aimanmalib/wira/main/brand/logo-512.png" width="112" height="112" alt="Wira logo"></p>

<h1 align="center">Wira</h1>

<p align="center"><a href="https://github.com/aimanmalib/wira/actions/workflows/ci.yml"><img src="https://github.com/aimanmalib/wira/actions/workflows/ci.yml/badge.svg" alt="CI"></a> <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache--2.0-13211f" alt="Licence: Apache-2.0"></a></p>

<p align="center"><b>Know which customer paid.</b><br>
An address for each customer of an exchange on Stellar, also in tokens that lose the customer number.<br>
<a href="https://wira.sasateguh.com"><b>live demo</b></a> · <a href="https://youtu.be/mdnie9Tz5HU">▶︎ video, 81 s</a> · <a href="#how-to-run">how to run</a> · <a href="#who-needs-this">who needs it</a> · <a href="docs/findings.md">findings</a> · <a href="docs/onchain.md">on-chain references</a> · <a href="docs/limits.md">limits</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

Exchanges take everyone's deposits at one Stellar address, and a memo says who paid. A payment in a custom token has no memo.
The customer number can go inside the address instead, but each token decides what happens to it.

Of the 35 custom tokens that moved lately on mainnet, 5 name the customer. With Wira 33 of the 35 do, in a simulation on mainnet.

![The first screen of the Wira site: know which customer paid. A field holds customer number 1042, with a button that pays on testnet. Beside it, what the exchange sees: a payment to the shared address from an unknown customer, and one to an own address from customer 1042](docs/images/site.png)

```console
$ npm ci && npm run build
$ ./wira try CBOOCGZSVRSZFRE4U2NWR2B4RXYVJWRCBTGOUD2JPI2TDJPWMTJX7FZP
eurSAFO     CBOO...7FZP
  number in the address   fails
  the customer's address  fails
  the twin of the token   names the customer
  who has to sign         the payer only
```

My contracts are on testnet only, and this still runs them with the real tokens. A public node simulates one transaction and
throws it away, so nothing is signed or sent. In it, the builds of this repository go into the
[Stellar Registry](https://github.com/stellar-registry/contracts), the contracts are created, and someone who holds the token now
pays one unit to one customer. No key, no wallet, no XLM. `./wira try --all` does it for the 35 tokens in about 15 seconds.

| A payment with a customer id, 35 custom tokens | To an M or W address, today | With Wira, tested |
|---|---|---|
| It arrives and the event names the customer | **5** | **33** |
| It arrives and the id is gone | 13 | 0 |
| The payment fails | 16 | 2 |
| Not confirmed | 1 | 0 |

"Today" comes from simulated payments on mainnet; for 2 tokens it is only what their code declares. "With Wira" was measured twice
with the same result for each token: by `wira try` on a mainnet node, and by `npm run fork` in a local host with a copy of the
state. Both assume the signature of the payer. The contracts are not audited. The 35 are the custom tokens that moved on mainnet
in 100,000 ledgers, and "id" is the customer number inside an M or W address.

| The wallet refuses the customer number | The same wallet pays that customer's address |
|---|---|
| ![Varial says that the token does not support a muxed address](docs/images/wallet-refused.png) | ![Varial shows the payment as sent](docs/images/wallet-paid.png) |

Varial 5.55.0 on testnet, customer 1042, a sample token I wrote. [The payment](https://stellar.expert/explorer/testnet/tx/574e8c3179343afead87acce4886d36f6e32433fc6367e0f47e5658c85438414)
and [the event that names 1042](https://stellar.expert/explorer/testnet/tx/e797964d6afe465ee9f0e5968a7b67c07d577d4523f4a75fd39b4fddb4536d87).

## Check each claim

| Claim | Command | Takes | Needs |
|---|---|---|---|
| The tests, the recorded results, the 35 tokens on mainnet, and each contract and transaction named here | `npm ci && npm run judge` | 3 min 20 s | Node 22.12, network |
| 5 of the 35 tokens keep the number | `./wira verify --offline` | 1 s | Node |
| A payment to a customer's own address names that customer | `npm run demo:deposit` | 30 s | Node, network |
| A twin carries the number | `npm run demo:twin` | 21 s | Node, network |
| 5,311 of the latest 5,394 payments into 42 exchange addresses carry a memo or a customer number | `npm run demand:exchanges -- --check` | 10 s | Node, network |
| 33 of the 35 name the customer on mainnet now, in a simulation | `./wira try --all` | 12 s | Node, network |
| The same 33 of the 35, in the test in a local host | `npm run fork` | 6 min 39 s | Rust, network |

The site needs no install: [wira.sasateguh.com](https://wira.sasateguh.com) pays on testnet with a number you type, without a wallet.

## Test results

Each time above is one run on 1 January 2027, from a clean clone with a limit of 2 CPUs. `npm run fork` includes the Rust build. The
tests, the browser runs, the clean clones on Node 22, 24 and 26, and more commands: [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md).

## What is new here

- **The list.** What each custom token that moved on mainnet in 100,000 ledgers does with a customer number. Reading the
  interface of a contract is not enough: 13 of the 35 take the number and leave it out of the event.
- **The twin.** Tokens that pay approved addresses only cannot use a new address for each customer. The twin holds nothing, moves
  the token straight to the approved address and names the customer.
- **The run on mainnet.** `wira try` runs contracts that are not deployed there with the real tokens, in one read-only call to a
  public node. [How it works](docs/decisions/0043-a-run-on-mainnet.md).

An address for each customer is an old idea from other chains. Here it is used only where the measurement says that it is needed.

Built for Stellar Hacks: Full Orbit, 14 December 2026 to 1 January 2027.

## How it picks an address

Protocol 30, live on mainnet since 23 November 2026, lets one contract receive at any number of W addresses, one for each
customer. The [upgrade guide](https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide) asks exchanges that use M
addresses for deposits to consider W addresses. It also gives the limit: "a function declared with a plain Address rejects a W
address, and one declared with MuxedAddress accepts both." Some tokens accept the payment and leave the number out of the
event. A token payment is a contract call, and Stellar
[does not allow a memo there](https://developers.stellar.org/docs/build/guides/transactions/send-and-receive-c-accounts), so the
address has to say who paid. The name of a token does not tell which way works, so Wira tests each one:

1. **The token keeps the number (5 tokens).** Give out the W or M address. Nothing else is needed.
2. **The token refuses or drops it (21 tokens).** Give each customer [a plain contract address](docs/how-it-works.md#the-deposit-address)
   made from your address and the number. It can be paid before anything exists there. Anyone may then call it to move the
   money on. The money can only go to you, and that event names the customer.
3. **The token pays approved addresses only (7 tokens).** It would refuse a new address, so the customer pays
   [the twin](docs/how-it-works.md#the-twin-of-a-token) of the token. The money goes straight to your approved address, and the
   event of the twin names the customer.

For the other 2 tokens no payment worked, not even a plain one. In the test the twin works for each of the 33, and there is
[a router](docs/how-it-works.md#the-router) for software that calls contracts itself: `wira address` lists the third group as
`router`. None of the contracts has an administrator. Each token with its way: [docs/routes.md](docs/routes.md). To ask for one
customer:

```sh
./wira address --token CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN --to CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5 --id 42
```

This one answers `deposit` and offers a twin, both without an address, because the factories are not on mainnet. Any site can
ask the same at [`/api/address`](docs/api.md).

- **A payment link** for one customer shows the address, its QR code and a button for Varial, on testnet:
  [an example](https://wira.sasateguh.com/pay?token=CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL&to=GBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUMEJ&id=1042&amount=1.5),
  and [how it works](docs/how-it-works.md#a-payment-link-for-each-customer).
- **`wira watch`** moves the money on from the addresses of a list of customers on testnet, and writes down who paid. It can be
  killed at any moment: `npm run demo:watch` shows that, and [here is how](docs/how-it-works.md#wira-watch).

## How a verdict is reached

A verdict rests on two kinds of evidence. The contract spec says which address type `transfer` declares. A pair of
simulations, equal except for the id, says what happens. The plain transfer is the control: if it fails too, the muxed
failure proves nothing.

![How a verdict is reached: read the spec, pay a plain address as the control, pay the same address with an id, then look for the id in the event](docs/images/verdict.svg)

This runs twice for each token, to a contract (C and W) and to an account (G and M). One token for each result, step by step:
[docs/examples.md](docs/examples.md). Method: [docs/method.md](docs/method.md). Parts and data flow:
[docs/architecture.md](docs/architecture.md).

## Findings

At ledger 66255376 (2026-12-29), 16 of the 35 custom tokens could not be paid to a muxed address (M or W): 15 confirmed by
simulation, 1 by the contract spec alone. The tokens that refuse both emitted 99.1% of the custom-token transfers counted.
Most of the tokens are small: 22 of the 35 had fewer than 10 transfers.

The 35 custom tokens run on 18 builds of contract code. The 3 busiest builds emitted 98.9% of the custom-token transfers
counted, and each of them refuses both M and W: SolvBTC and xSolvBTC (Solv Protocol); eurSAFO, SAFO, gbpSAFO and chfSAFO
(Spiko); EUTBL, USTBL and UKTBL (Spiko). 10 of the 13 tokens that drop the id share one build. The names come from the
public labels of tokens in each build; the same code does not prove the same publisher.

![The top of the atlas: the custom tokens with a public label first, each with its supply, its transfers, a verdict for W and M addresses, and the way to pay it that worked in the test](docs/images/atlas.png)

A token that takes only plain addresses works as designed, and accepting an id is a choice of each token team. Full table:
[docs/findings.md](docs/findings.md). Data: [atlas/mainnet.json](atlas/mainnet.json).

## How to run

Needs Node 22.12 or later and nothing else: no key, account, funds, Docker or Rust. There are no environment variables.

```sh
npm ci && npm run judge
```

`judge` builds the tools, runs the unit tests, derives the recorded verdicts again, compares the figures in these texts
with the atlas, measures three atlas tokens again on mainnet, runs `./wira try --all`, and asks testnet about each contract
and transaction in [deployments/claims.json](deployments/claims.json). The last line starts with `PASS`. If no public endpoint
answers, the network steps say `LIVE SKIPPED` and the offline steps still count. To name a mainnet endpoint, use
`npm run judge -- --rpc <url>`.

Then ask about any token, or about a build that is not deployed yet. The tool is not on npm. The last line runs the file of the release, without a clone. It is also a plugin for the [Stellar CLI](https://developers.stellar.org/docs/tools/cli), tried with version 30.1.0:

```sh
./wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN
./wira check --wasm fixtures/own-wasm/sample_legacy_token.wasm    # reads the declared type only; exits with 1 when it refuses an id
export PATH="$PWD/node_modules/.bin:$PATH" && stellar wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN
npm exec --yes --allow-remote=root --package=https://github.com/aimanmalib/wira/releases/download/v1.1.0/wira-1.1.0.tgz -- wira try CBOOCGZSVRSZFRE4U2NWR2B4RXYVJWRCBTGOUD2JPI2TDJPWMTJX7FZP
```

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

## Who needs this

| Who | What to do |
|---|---|
| Exchanges and custodians | Ask `./wira address` or the [API](docs/api.md) which kind of address to give a customer before you offer deposits in a token. If an M or W address does not work, the answer names [the way that did in the test](docs/routes.md) |
| Wallets | Ask the [API](docs/api.md) or run `./wira check <contract> --json` before the payer signs. Warn when the payment would fail or arrive without its id |
| Token teams | Before you deploy, read the build with `./wira check --wasm <file>`. Measure a deployed contract with `./wira check <contract>`, or `stellar wira check <contract>`, or on each push with [the action](docs/api.md#a-check-in-your-workflow). If you can upgrade it, the change is one type, one name and one event field: the destination of `transfer` becomes `to_muxed: MuxedAddress`, and its event names the id. [Guide with the whole change](docs/fix.md) |
| Teams building deposit vaults on W addresses | A vault can only take in tokens that accept its address. Choose from those, or give each depositor [a plain address](docs/how-it-works.md#the-deposit-address), which is on testnet |

**Size.** Spiko is the largest platform for tokenised assets on Stellar: RWA.xyz showed $2.6B on 30 December 2026
([source](https://app.rwa.xyz/networks/stellar)). Its tokens in the atlas refuse a customer id. Between ledger 66270148
and ledger 66270150, the contracts reported a supply of 1,952,053,907.74 eurSAFO, 214,944,009.39 EUTBL, 161,377,824.88
SAFO and 272.97 SolvBTC. These are different currencies, so they cannot be added up. Each token: [docs/supply.md](docs/supply.md).

**Exchanges.** On 2026-12-31, before ledger 66281156, 42 exchange addresses that ask for a memo had been paid in the
last 7 days. 5,311 of the 5,394 latest payments into them (98.5%) carried a memo or a muxed id. 2,162 of the 5,394 came
from an address that paid for two or more memos or ids at the same exchange address, so the sender does not say who the
customer is. In 100,000 ledgers none of the exchange addresses I read received one of the 35 tokens. This is for the day
an exchange opens deposits in one of them. Kraken
[says](https://support.kraken.com/articles/360000184543-what-is-the-memo-for-stellar-lumens-xlm-deposits-) that all its
accounts use a single Stellar address, and that it takes muxed addresses. Of the 36,650 transfers of the 35 custom tokens
in the atlas, none carried one. A custom token moves by contract call, which has no memo, so the id has to be in the
address. Names, method and limits: [docs/demand.md](docs/demand.md).

**Many payers, one account.** In the 100,000 ledgers before ledger 66281156, 1,146 different payers sent custom tokens to one account, in 1,566 payments.
None of those payments carried a customer id. The account that opened it is labelled Spiko on StellarExpert, and the same account opened each of the 40 payers I looked at.
So Spiko can tell them apart by account. A business with one approved address sees only the sender. `npm run demand:fan-in` counts again.

**Others say so too.** The README of
[Muxflow](https://github.com/TS-mfon/muxflow/blob/b60bd7f1aabc5f64eb3e29e8060b367992f4deb9/README.md#L48), which attributes
payments by W address: "CAP-84 does not make every Soroban contract accept `W...` destinations." Two public projects that take payments keep custom tokens away from such addresses, and their READMEs say why:

- [Sluice](https://github.com/Lideeyah/sluice/blob/53de604f2ce35c19866050df2a7cf7585ea3e3fb/README.md?plain=1#L102): "A custom token cannot go to an address with an id, because custom tokens cannot be relied on to deliver it."
- [Kite](https://github.com/Kite-01/server/blob/e247c75872d5b630b7fc0c6cbc04a1d60f90e1ca/README.md?plain=1#L49): "`M…` addresses are only accepted for Stellar Asset Contract tokens, as a custom SEP-41 token may not support them."

None of the three uses Wira, and I have not contacted them.

**Wallets.** Varial (formerly Freighter) is the wallet built by the Stellar Development Foundation. It offers a customer number
when it finds a parameter called `to_muxed`. 12 of the 35 have one, and 10 of the 12 leave the number out of the event. Its send screen
could not pay a twin; [the payment link](https://stellar.expert/explorer/testnet/tx/611dcc6f927d34ecce4ed31e3c2d22c81c7b93cd6430726178221b03498e11e7) prepares that payment, and the
same wallet signs it. What it did, screen by screen: [docs/wallets.md](docs/wallets.md).

## What already exists

Checked on 1 January 2027. I found no published list of which mainnet tokens accept a muxed payment.

| Project | What it does | What Wira adds |
|---|---|---|
| [w-address-tour](https://github.com/kalepail/w-address-tour), [hilbert-hollow](https://github.com/stellar-experimental/hilbert-hollow) | Teach how W addresses work | Data about real tokens |
| [soroindex](https://github.com/Soroban-CII/soroindex) | Indexes contracts by the interfaces they match. Since 22 December a self-hosted index can list the tokens that declare `MuxedAddress` | A simulated payment beside the declared type, which shows the tokens that take the id and drop it, and published results for mainnet tokens |
| [sepcheck41](https://github.com/mxrtins01/sepcheck41), [soroban-guard](https://github.com/sorobanguard-dev/soroban-guard) | Test a token against SEP-41 | A verdict on the id, for tokens already on mainnet |
| [muxbook](https://github.com/muxbook/muxbook-contracts) | One contract holding funds for many customers, each with a W address | Its README notes that tokens with a plain `Address` reject W. Wira shows which, and routes around it |
| `stellar contract info interface`, [bellcheck](https://github.com/bellcheck-org/bellcheck) | Print the interface of a contract; find what Protocol 30 affects in its source or its interface | A verdict, and evidence from simulation |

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

[A payment to a deposit address](https://stellar.expert/explorer/testnet/tx/d1dc3f47fc2cbc1ee1a8a367c5ad4a7dca500cf7efcd3f7cc2f920697b4ce137), [the call that moved the money on](https://stellar.expert/explorer/testnet/tx/1745ae07c24a5609d22b19e18642f33c69d05682b6e460adfd8cfb6bc30cbeea),
[one through the twin](https://stellar.expert/explorer/testnet/tx/ed8af280283065c49f64948c1080a1a3b3340258798bf0c76061dea28d57be63) and [one through the router](https://stellar.expert/explorer/testnet/tx/efa8d7bd5829e6ab0bf5fa8315206f7b4ee0058dbda5ac8e607d6bdb53406a23).
All of them, with the recorded RPC answer for each: [docs/onchain.md](docs/onchain.md). `npm run judge:claims` asks testnet about each of them.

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

[Method](docs/method.md) · [API](docs/api.md) · [Fix your token](docs/fix.md) · [Wallets](docs/wallets.md) · [Limits](docs/limits.md) · [Architecture](docs/architecture.md) · [Contracts](docs/contracts.md) ·
[Test results](docs/TEST-RESULTS.md) · [Findings](docs/findings.md) · [On-chain references](docs/onchain.md) ·
[Decisions](docs/decisions) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

Not affiliated with the Stellar Development Foundation or with any token listed. Each verdict is a measurement at the
ledger shown. Token teams can measure again with `./wira check <contract>`.

## License

Apache-2.0, see [LICENSE](LICENSE). Project labels and fonts have their own licences, listed in [NOTICE](NOTICE).
