# Demand for deposit tags

## How exchanges know whose money arrived

On 2026-12-31, before ledger 66281156, 42 exchange addresses that ask for a memo had been paid in the last 7 days. 5,311 of the 5,394 latest payments into them (98.5%) carried a memo or a muxed id. 2,162 of the 5,394 came from an address that paid for two or more memos or ids at the same exchange address, so the sender does not say who the customer is. Kraken [says](https://support.kraken.com/articles/360000184543-what-is-the-memo-for-stellar-lumens-xlm-deposits-) that all its accounts use a single Stellar address, and that it takes muxed addresses. 1,115 of the 1,121 latest payments into that address (99.5%) carried a memo or a muxed id.

In 100,000 ledgers none of the exchange addresses I read received one of the 35 tokens.

Of the 36,650 transfers of the 35 custom tokens in the atlas, none carried one. A custom token moves by contract call, and a contract call has
no memo, so the id has to be in the address.

- **Which addresses.** Those that the [public directory](https://github.com/stellar-expert/public-directory) of StellarExpert
  tags `exchange` and `memo-required`: 91, of which 42 were paid in the 7 days before ledger 66281156. A
  label in the directory is not a statement by the exchange.
- **Which payments.** Classic payments that arrived, among the latest of each address on Horizon. Contract calls are not counted.
- **What it does not say.** These addresses ask for a memo, so a high share is expected. It shows how their owners tell
  customers apart. No exchange took part, and none has asked for this project.

<details>
<summary>Each name</summary>

| Name in the directory | Addresses | Payments read | Memo | Muxed id | Neither |
|---|---|---|---|---|---|
| Binance Deposits | 1 | 160 | 159 | 0 | 1 |
| Bitfinex | 1 | 155 | 155 | 0 | 0 |
| Bitpanda Deposits | 1 | 121 | 113 | 0 | 8 |
| Bitrue | 1 | 146 | 146 | 0 | 0 |
| Bitstamp | 2 | 248 | 248 | 0 | 0 |
| Bybit | 1 | 149 | 148 | 0 | 1 |
| CEX.IO | 1 | 177 | 174 | 0 | 3 |
| ChangeHero | 1 | 94 | 93 | 0 | 1 |
| Changelly | 1 | 190 | 184 | 0 | 6 |
| Coinbase | 2 | 137 | 112 | 0 | 25 |
| Coinbase Deposits | 10 | 1,070 | 1,052 | 0 | 18 |
| Coinbase Desposits | 1 | 102 | 102 | 0 | 0 |
| Coinhako | 1 | 172 | 168 | 0 | 4 |
| GateIO | 1 | 140 | 140 | 0 | 0 |
| GOPAX | 1 | 164 | 164 | 0 | 0 |
| HitBTC | 1 | 67 | 56 | 0 | 11 |
| IndoDax | 1 | 98 | 98 | 0 | 0 |
| Kraken | 2 | 278 | 264 | 14 | 0 |
| KuCoin | 1 | 108 | 108 | 0 | 0 |
| Mercado Bitcoin | 1 | 167 | 165 | 0 | 2 |
| MEXC | 1 | 135 | 135 | 0 | 0 |
| NDAX | 1 | 199 | 199 | 0 | 0 |
| OKEX | 1 | 127 | 127 | 0 | 0 |
| Paribu | 1 | 94 | 94 | 0 | 0 |
| RippleFox | 1 | 132 | 131 | 0 | 1 |
| Robinhood | 1 | 160 | 160 | 0 | 0 |
| SideShift | 1 | 158 | 157 | 0 | 1 |
| Upbit Deposits | 1 | 200 | 200 | 0 | 0 |
| Uphold | 1 | 123 | 123 | 0 | 0 |
| WhiteBIT | 1 | 123 | 122 | 0 | 1 |
| **All** | 42 | 5,394 | 5,297 | 14 | 83 |

</details>

`npm run demand:exchanges` counts again now. `npm run demand:exchanges -- --check` repeats the saved count at its own ledger.

## How many payers share one address in the custom tokens

In the 100,000 ledgers before ledger 66281156, 1,146 different payers sent custom tokens to one account, in 1,566 payments. None of those payments carried a customer id.

| Address | Different payers | Transfers | With an id | Tokens |
|---|---|---|---|---|
| `CAVZK26ERVGKGXLQGEOKPAQGIZS2YKN4BSXOYDMUY365EV66ZNSFEDBS` | 1,761 | 2,351 | 0 | eurSAFO 1,995, EUTBL 239, SAFO 61, USTBL 25, gbpSAFO 23, UKTBL 6, chfSAFO 2 |
| `GDIOD5AQAAJOPWFZFPFYLS5YTGSPNF7COOXRWDLCB7MKRWQSI26TWTXZ` | 1,146 | 1,566 | 0 | eurSAFO 1,495, EUTBL 69, USTBL 2 |
| `CCNXGPE4AQCSNEBZO3XJDKKDI3CRLYMVS6UWBBTVDLALLWMJEXBORQ2A` | 55 | 13,053 | 0 | SolvBTC 6,531, xSolvBTC 6,522 |
| `CCS4AZ5ORM6VLLPJTJUFRNXWBMHOO3L5WHHRPL2ZMILE35ZDMQFHOQMJ` | 23 | 69 | 0 | CPAL 69 |
| `CAHCUKBPTW5DR5RNXOHCTJD5U76A6EEZXYZAQFRQEEQRXQ3CRUZ6Z3MO` | 22 | 43 | 0 | CPAL 36, CPAL 7 |
| `CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK` | 18 | 210 | 0 | SolvBTC 141, XAUM 50, xSolvBTC 17, LUMEN 2 |
| `CD2O2B6PWKXDVFXMHXHQMF25C4TWOSQAENA7DNFR5G27F5CHJ7AJP5F6` | 12 | 304 | 0 | SolvBTC 304 |

- **Which transfers.** Each `transfer` event of the 35 custom tokens in the atlas, from ledger 66181156 up to ledger 66281156: 38,540
  transfers to 2,209 addresses. A payer is the address that the tokens left. The table lists each address with 10 or
  more payers.
- **Accounts and contracts.** An address that starts with C is a contract, such as a pool. When a payer calls it, it knows
  who paid. An account, which starts with G, only sees what the payment says.
- **How an id was looked for.** In the event. A token that drops the id does not show it there, so for those the 159
  signed transactions were read too.
- **Whose account it is.** The account with 1,146 payers was opened by an account that StellarExpert labels Spiko, and the
  first address in the table is labelled Spiko - Redemption Manager. The same account opened each of the 40 payers I looked
  at, so Spiko can tell its payers apart by account. A business with one approved address sees only the sender.
- **What it does not say.** Why the account was paid, or that a payment was lost. The 40 payers are a sample.
  More in [limits.md](limits.md#the-count-of-payers-that-share-an-address).

`npm run demand:fan-in` counts again now. `npm run demand:fan-in -- --check` repeats the saved count at its own ledgers, while the
endpoints keep them (about seven days).

## How many XLM and USDC transfers carry a tag

Generated by `npm run demand` from [`atlas/demand.json`](../atlas/demand.json), measured on 2026-12-29.

Before ledger 66248472, 470 of the last 5,000 XLM transfers (9.4%) and 522 of the last 5,000 USDC transfers (10.4%) carried a deposit tag (memo or muxed id).

| Asset | Transfers read | With a deposit tag | Share | Text memo | Number: muxed id or memo | Hash memo | Oldest ledger |
|---|---|---|---|---|---|---|---|
| XLM | 5,000 | 470 | 9.4% | 378 | 72 | 20 | 66248188 |
| USDC | 5,000 | 522 | 10.4% | 502 | 18 | 2 | 66247987 |

## Why this matters for custom tokens

XLM and USDC move in classic payments, which can carry a memo, and through Stellar Asset Contracts, which accept muxed
addresses. A custom token moves only by contract call, and a contract call has no memo. The only place left for the tag is
the address, so it works only in a token that accepts a muxed address and names the id. Which ones do:
[findings.md](findings.md).

## How it was counted

- The latest `transfer` events of each asset contract were read, back from the ledger above.
- A transfer counts when its event has `to_muxed_id`. The network fills that field from a muxed destination or, for a
  classic payment, from the memo ([CAP-67](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0067.md)).

## New projects that name these addresses

On 2026-12-29, GitHub searches found 232 public repositories created since 2026-12-14 with "muxed" and "stellar" in the README, and 121 public repositories with "W address" and "stellar" in the README.

| Search | Repositories |
|---|---|
| [`"muxed" stellar in:readme created:>=2026-12-14`](https://github.com/search?q=%22muxed%22+stellar+in%3Areadme+created%3A%3E%3D2026-12-14&type=repositories) | 232 |
| [`"W address" stellar in:readme created:>=2026-12-14`](https://github.com/search?q=%22W+address%22+stellar+in%3Areadme+created%3A%3E%3D2026-12-14&type=repositories) | 121 |

The numbers are from [`atlas/github-mentions.json`](../atlas/github-mentions.json), which `npm run demand:github` writes.

## What it does not say

- **A tag is not always a customer deposit.** Senders also write notes in text memos, such as the name of a reward.
- **A tag is not always a muxed id.** Text and hashes are memos. A number can be either, and the event does not say which.
- **A repository that names an address does not need Wira for that reason.** The searches show how often the subject comes
  up in new work. One repository can be in both, so the two numbers must not be added.
- **It is a short stretch of time.** The share changes with the hour and with who is sending.

## Repeat it

```sh
./wira demand --ledger 66248472    # the same transfers, while the endpoints keep them (about seven days)
./wira demand                      # the latest transfers now
npm run demand:github              # the GitHub searches now; the numbers change from day to day
```
