# 0034. A real wallet was tried, and it cannot pay a twin from its send screen

- Status: accepted
- Date: 2026-12-31
- Replaces: in [0033](0033-two-ways-on-the-panel.md), "from a wallet: the twin" and "no wallet was tried yet"; in
  [0025](0025-wallet-rule.md), "the app itself was not tested"

## Context

The twin ([0031](0031-token-twin.md)) was made so that a payer can use an ordinary wallet. That was read from the source of the wallet
and never tried. `npm run demo:wallet` now drives the released build of Varial 5.55.0 on testnet.

## What happened

| Sent from the send screen | Result |
|---|---|
| The sample token to an M address | The wallet stops: this token does not support it |
| The sample token to a deposit address | Paid, and the `sweep` after it names the customer |
| The twin to the M address | The wallet takes the address. Its server does not prepare the payment |
| The twin to an account with a memo | The wallet turns the two into the same M address. Same answer from the server |

The server refuses each transfer whose authorization covers a call to a second contract. The twin holds nothing, so it has to call the token
for the payer. No change of the twin that keeps this property gets past that rule.

The wallet also asks for the fee with an amount of 0. The sample token and the twin refuse 0, so the screen shows an error until its send
settings are opened. Accepting 0 would remove that step for a token, and would not help the twin.

## Decision

- **The texts say which way a wallet can pay:** the deposit address. The twin is for an app that calls contracts.
- **The attempts that failed are part of the saved run,** with the words on the screen and the answer of the server.
- **`wira verify --offline` checks the run** against the contracts on testnet and the two saved transactions.
- **The contracts stay as they are.**
- **The script keeps the recovery phrase in memory.** It takes no screenshot before the import is over, and an error in that step prints the
  name of the step only. The wallet is downloaded at each run and checked against a hash. It is not in this repository.

## Consequences

- A token that pays approved addresses only has no way from this screen today. Its twin needs another app.
- A new release of the wallet, or a change on its server, needs a new run. The script stops if the server prepares the twin payment.
