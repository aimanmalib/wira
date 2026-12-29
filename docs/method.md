# Method

How Wira decides whether a token can be paid to a muxed address.

## Why the address has to carry the id

A classic Stellar payment can carry a memo. A contract call cannot. The Stellar guide on
[contract accounts](https://developers.stellar.org/docs/build/guides/transactions/send-and-receive-c-accounts) says that
this kind of transaction "doesn’t allow for the ‘memo’ field to be used". The network enforces it: `validateSorobanMemo` in
[TransactionFrame.cpp](https://github.com/stellar/stellar-core/blob/master/src/transactions/TransactionFrame.cpp) refuses a
contract call with a memo or a muxed source account. A custom token moves only by contract call, so the destination
address is where the id can go:

- **M address:** an account (G) and a 64-bit id.
- **W address:** a contract (C) and a 64-bit id, since Protocol 30 (CAP-84).

## First evidence: the contract spec

Wira reads the published spec and finds `transfer`. A destination declared as `Address` refuses a muxed address before
the token code runs. One declared as `MuxedAddress` takes both, but the spec cannot say what the token does with the id.

## Second evidence: simulation

For one payer, Wira simulates four transfers of the smallest unit: to a C address, to the same address with an id (W),
to a G address, and to the same address with an id (M). The simulations change nothing, need no signature and cost nothing.

- The transfer to the plain address is the **control**. It shows that this payer can pay at all.
- The muxed transfer counts only next to a control that worked.
- The `transfer` event of a muxed payment is read for the id. SEP-41 tokens put it in `to_muxed_id`.

The payer is a recent recipient of the token, found through its events. The destinations and the id are in
`wira.config.json`.

**Tokens with an allow list** refuse these destinations even without an id, so the control fails. Wira then takes the
recipient from the token's own events too: an address that sent or received it before, a contract for W and an account for
M. The same rule holds. The plain payment to that address has to work before the one with an id counts. The record names
the address in `to`, and `--recipient` repeats it. Reasons: [decision 0015](decisions/0015-recipients.md).

## Verdicts

| Verdict | Meaning |
|---|---|
| `tags_id` | The payment works and its event names the id |
| `drops_id` | The payment works, but its event does not name the id |
| `rejects` | The plain payment works and the same payment with an id fails |
| `rejects_static` | The spec declares `Address`, and no control worked, neither to the probe address nor to a participant |
| `accepts_static` | The spec declares `MuxedAddress`, and no control worked either |
| `not_sep41` | `transfer` is not that of a fungible token |
| `unknown` | The two kinds of evidence disagree |

The complete table of cases is in [decision 0002](decisions/0002-evidence-and-verdicts.md), the code in
[`classify.ts`](../packages/core/src/classify.ts). How the live measurement copes with public endpoints is in
[decision 0003](decisions/0003-live-measurement.md).

## Which tokens are measured

The atlas counts `transfer` events over 100,000 ledgers and measures each custom token that emitted one. Contracts whose
`transfer` is not the one of a fungible token are listed apart. The most active Stellar Asset Contracts are added for
comparison. Rules and consequences are in decisions [0006](decisions/0006-atlas-sample.md) and
[0009](decisions/0009-token-census.md).
