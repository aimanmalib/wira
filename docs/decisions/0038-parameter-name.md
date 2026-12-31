# 0038. The changed token calls its destination `to_muxed`

- Status: accepted
- Date: 2026-12-31
- Replaces: in [0019](0019-changed-token.md), "`transfer` takes `to: MuxedAddress`", the contract and its address

## Context

The guide for token teams told them to write `to: MuxedAddress`. That is what SEP-41 shows, and the event then names the id. But Varial
decides by the name of the parameter ([0025](0025-wallet-rule.md)): it offers a customer number only when it finds `to_muxed`. A token
that followed the guide could carry the number, and this wallet would still not take an M address for it.

## Decision

- **The parameter is `to_muxed`**, as in the example token of the Stellar repositories. The type, the event and the checks stay the same,
  so a payment to a plain address is what it was.
- **The second sample token is deployed again, and no other contract.** The old one stays on testnet. Only
  `fixtures/twin-addresses.json` still names it, as one of the contracts whose twin address was asked of the factory.
- **An amount of 0 is still refused.** The wallet asks for the fee with 0 first, so its user opens the send settings once. Accepting 0
  would be another change, and the difference on the guide should be the one that a team needs.
- **`wira check --wasm` prints the name** and what the wallet does with it. The exit code does not follow it: a name is one wallet's
  rule, and SEP-41 allows others.
- **The claim is a payment.** `npm run demo:wallet-fixed` sends the token to an M address from the send screen of the released wallet, and
  `wira verify --offline` checks the saved transaction.

## Consequences

- A client that passes arguments by name has to follow the new one. The guide says so.
- The rule is that of one wallet at one version. Its settings are in `wira.config.json` under `wallet`.
