<p align="center"><img src="https://raw.githubusercontent.com/aimanmalib/wira/main/brand/logo-512.png" width="112" height="112" alt="Wira logo"></p>

<h1 align="center">Wira</h1>

<p align="center"><a href="https://github.com/aimanmalib/wira/actions/workflows/ci.yml"><img src="https://github.com/aimanmalib/wira/actions/workflows/ci.yml/badge.svg" alt="CI"></a> <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache--2.0-13211f" alt="Licence: Apache-2.0"></a></p>

<p align="center"><b>Which Stellar tokens can be paid to a muxed address (M or W), measured on mainnet.</b><br>
<a href="https://wira.sasateguh.com"><b>live demo</b></a> · <a href="https://youtu.be/75iHJkT5HsI">▶︎ video, 78 s</a> · <a href="#how-to-run">how to run</a> · <a href="#who-needs-this">who needs it</a> · <a href="docs/findings.md">findings</a> · <a href="docs/onchain.md">on-chain references</a> · <a href="docs/limits.md">limits</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

5 of the 35 custom tokens that moved in the last 100,000 ledgers keep a customer id. The other tokens refuse the payment, drop
the id, or could not be confirmed.

Protocol 30 lets one contract receive at any number of W addresses, one for each customer. The Ideas tab of this event asks
for it: "One contract, a million deposit addresses." Before a team builds that, it needs to know which tokens such a
contract can receive. Wira measures it.

![The first screen of the Wira site: which address should your customer pay? XAUM is chosen, and the answer is an M address with the customer id marked. Two rows of signs show 5 of the 35 custom tokens today, and 33 of the 35 with Wira, tested, not sent](docs/images/site.png)

## Check it in two minutes

1. Open [wira.sasateguh.com](https://wira.sasateguh.com). The first screen says which address to give a customer for
   each token. "Run it on testnet" pays a deposit address there. "Measure again now" asks mainnet for a fresh answer.
2. Run `npm ci && npm run judge` in a fresh clone. It needs Node 22.12 or later and nothing else. The last line starts
   with `PASS`.
3. Contract ids and transaction hashes are in [docs/onchain.md](docs/onchain.md). What is mocked or unfinished is in
   [docs/limits.md](docs/limits.md).

Built for Stellar Hacks: Full Orbit, 14 December 2026 to 1 January 2027.

An exchange or wallet often takes deposits from many customers at one address. The id inside a muxed address says whose
money it is. A token payment is a contract call, and Stellar
[does not allow a memo there](https://developers.stellar.org/docs/build/guides/transactions/send-and-receive-c-accounts),
so the address has to carry the id.

Whether that works is up to each token. The
[Protocol 30 guide](https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide) says: "a function declared with a
plain Address rejects a W address, and one declared with MuxedAddress accepts both." Some tokens accept the payment and
leave the id out of the event. You cannot tell from the token's name or symbol.

Wira does three things about it:

- **Measures.** It reads the contract spec and simulates the same transfer with and without an id. Nothing is sent.
- **Publishes.** The atlas holds the result for each custom token that moved, with the recorded answers it follows from.
- **Works around it.** A small router contract, on testnet, pays an M or W address in a token that refuses one.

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

![The top of the atlas: the custom tokens with the most transfers, with a verdict for W and M addresses](docs/images/atlas.png)

This is a compatibility note. A token that takes only plain addresses works as designed, and
accepting an id is a choice of each token team. Full table: [docs/findings.md](docs/findings.md). Data:
[atlas/mainnet.json](atlas/mainnet.json).

## How to run

Needs Node 22.12 or later and nothing else: no key, account, funds, Docker or Rust. There are no environment variables.

```sh
npm ci && npm run judge
```

`judge` builds the tools, runs the unit tests, derives the recorded verdicts again, compares the figures in these texts
with the atlas, and measures three atlas tokens again on mainnet. The last line starts with `PASS`. If no public RPC
endpoint answers, the mainnet step says `LIVE SKIPPED` and the offline steps still count. To name an endpoint, use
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

## Verify every claim

| Claim | Command | What you should see |
|---|---|---|
| Three reference tokens refuse, tag and drop the id | `npm run judge` | SolvBTC `rejects`, XAUM `tags_id`, CPAL `drops_id` |
| The verdicts follow from recorded RPC answers | `./wira verify --offline` | `same` on each line, then the atlas line |
| The atlas still matches mainnet | `./wira verify --sample 5` | five random rows, `same` or `consistent` |
| The figures in the texts come from the atlas | `npm run check:numbers` | the texts agree with the atlas |
| Three builds emit nearly all of these transfers | `./wira stats --json` | `builds`: each code hash with its tokens, transfers and verdicts |
| Transfers of XLM and USDC carry deposit tags | `./wira demand` | the share in the latest transfers now, in about half a minute |
| The name of a parameter does not say what a token does with the id | `npm run compare:wallet` | 35 tokens, each with the wallet's rule and the measurement; no network needed |
| New repositories name these addresses | `npm run demand:github` | the two GitHub searches now; the numbers change from day to day |
| Any site can ask the API | `curl -sD - -o /dev/null https://wira.sasateguh.com/api/atlas.json` | `access-control-allow-origin: *` |
| The Stellar CLI finds the plugin | `stellar plugin ls`, with the `PATH` from [How to run](#how-to-run) | `wira` in the list |
| The router pays a token that refuses W | `npm run demo:testnet` | one refusal, two payments, both credited to one id |
| The change makes a token accept and name the id | `npm run compare:testnet` | the first sample token `rejects`, the second `tags_id`, then a payment credited to its id |
| The site pays a deposit address on testnet | `curl -N -X POST https://wira.sasateguh.com/api/demo/deposit` | one line for each step: `refused`, `address`, then `paid` and `credited` twice, with new transactions |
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
| Router | [`CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G`](https://stellar.expert/explorer/testnet/contract/CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G) |
| Sample token (mock) | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) |
| Sample token after the change (mock) | [`CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX`](https://stellar.expert/explorer/testnet/contract/CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX) |
| Demo recipient | [`CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5`](https://stellar.expert/explorer/testnet/contract/CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5) |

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
| Stellar testnet | [The router, two sample tokens and the demo recipient](docs/onchain.md), all deployed. `npm run demo:testnet` and the button on the site pay through the router, `npm run compare:testnet` pays the changed token directly | Yes, with test keys and test funds |
| Your computer, no network | `./wira verify --offline` derives each verdict again from [atlas/evidence](atlas/evidence), with the same code as a live check | No |
| [wira.sasateguh.com](https://wira.sasateguh.com) | The atlas as measured at the ledger shown, a live check when you ask, and the testnet button | On testnet only |

### The router

The router has one function, `pay(token, from, to, amount)`:

1. The payer authorizes all four arguments, so nobody else can change the id.
2. The router splits `to` into its base address and its id. An address without an id is refused.
3. It reads the balance of the base address and calls the token's own `transfer`, from the payer straight to that address.
4. It reads the balance again. The difference is the amount that arrived, which is smaller if the token takes a fee.
5. It emits a `routed` event with the base address, the token, the payer, that amount and the id.

The router holds no money and has no storage, administrator or upgrade path. The recipient has to read events from a
router it knows; [examples/receiver-indexer.ts](examples/receiver-indexer.ts) shows how. Code:
[contracts/router/src/lib.rs](contracts/router/src/lib.rs).

### Before and after the change

For a token team that can upgrade: two mock tokens on testnet, equal except for this change and their names. In the
second one, `transfer` takes a `MuxedAddress`, and its event names the id when there is one. Both were measured by the
code behind `wira check`. `npm run readme:examples` writes this section from the saved answers.

|  | Before: `WMOCK` | After: `WMOCKM` |
| --- | --- | --- |
| Contract | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) | [`CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX`](https://stellar.expert/explorer/testnet/contract/CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX) |
| Source | [sample-legacy-token](contracts/sample-legacy-token/src/lib.rs) | [sample-muxed-token](contracts/sample-muxed-token/src/lib.rs) |
| Spec | `transfer(from: address, to: address, amount: i128)` | `transfer(from: address, to: muxed_address, amount: i128)` |
| Pay a contract | Works. Event data: `1` | Works. Event data: `1` |
| The same contract with an id | Fails: `Error(WasmVm, InvalidAction)` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| Pay an account | Works. Event data: `1` | Works. Event data: `1` |
| The same account with an id | Fails: `Error(WasmVm, InvalidAction)` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| Verdict | W `rejects`, M `rejects` | W `tags_id`, M `tags_id` |
| Ledger | 6513230 | 6513232 |
| All answers | [sample_token.json](fixtures/testnet/sample_token.json) | [sample_muxed_token.json](fixtures/testnet/sample_muxed_token.json) |

A payment without an id works as before, and the event it leaves is the same. `npm run compare:testnet` repeats both
measurements with a new test key, then sends a payment with an id straight to the second token. The change line by line,
what it means for existing callers and how to test it: [docs/fix.md](docs/fix.md).

## Who needs this

| Who | What to do |
|---|---|
| Exchanges and custodians | Look the token up in [the atlas](docs/findings.md) before you offer deposits to M or W addresses. If it refuses them, the deposit fails. If it drops the id, the deposit arrives and nothing says whose it is |
| Wallets | Ask the [API](docs/api.md) or run `./wira check <contract> --json` before the payer signs. Warn when the payment would fail or arrive without its id |
| Token teams | Before you deploy, read the build with `./wira check --wasm <file>`. Measure a deployed contract with `./wira check <contract>`, or `stellar wira check <contract>`, or on each push with [the action](docs/api.md#a-check-in-your-workflow). If you can upgrade it, the change is one type and one event field: the destination of `transfer` becomes a `MuxedAddress`, and its event names the id. [Guide with the whole change](docs/fix.md) |
| Teams building deposit vaults on W addresses | A vault can only take in tokens that accept its address. Choose from those, or have the others paid through [the router](#the-router), which is on testnet |

**Deposits.** XLM and USDC show how often a payment says whose it is. Before ledger 66248472, 470 of the last 5,000 XLM
transfers (9.4%) and 522 of the last 5,000 USDC transfers (10.4%) carried a deposit tag (memo or muxed id). A tag is not
always a customer deposit, because senders also write notes in memos. A custom token has no memo to use, so its tag has
to be in the address. Method and limits: [docs/demand.md](docs/demand.md).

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

Varial (formerly Freighter) is the wallet built by the Stellar Development Foundation. I read the source of
[release 5.55.0](https://github.com/stellar/freighter/releases/tag/5.55.0), dated 22 December 2026, next to the measurements in this repository. I did not test the app itself.

- **W addresses.** The send screen [blocks a W address for each custom token](https://github.com/stellar/freighter/blob/bad38ffc05714e10d5ea2298c2cec180337e25f2/extension/src/popup/components/send/SendAmount/index.tsx#L335-L344). [The change that added this](https://github.com/stellar/freighter/pull/3047) says "Only a SAC accepts `W`." In simulations, 18 of the 35 custom tokens accept one, and 5 of the 35 also keep the id.
- **M addresses and memos.** The wallet [looks for a parameter named `to_muxed`](https://github.com/stellar/freighter/blob/bad38ffc05714e10d5ea2298c2cec180337e25f2/extension/src/helpers/muxedAddress.ts#L51-L61). 12 of the 35 have one. 10 of the 12 leave the id out of the event, so the money arrives without a name. 3 tokens without that name do keep the id.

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
| Router | Real contract on testnet. Not audited, not on mainnet |
| Token in the router demo | Mock, written so that something refuses W. No value |
| Token after the change | Mock on testnet, not audited. It shows the change, and is not a complete token to copy |
| Demo recipient | Only an address to receive at. It cannot send tokens on |
| Button that runs the router on the site | Real testnet transactions, paid by a test key the server makes for each run |
| Wallet connection on the site | Not done. You cannot pay from your own account there |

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
