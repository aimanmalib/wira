# 0031. A twin for a token, so that a plain transfer keeps the id

- Status: accepted
- Date: 2026-12-31

## Context

The router names the customer for tokens that refuse a muxed address or drop its id, but a payer has to call `pay` on it. A wallet calls
`transfer` on a token and nothing else. A deposit address takes a plain transfer, but some tokens pay approved addresses only and
refuse it.

## Decision

- **A second contract stands next to the token, and it has the functions that a payment needs.** `twin` answers `balance`, `decimals`
  and `symbol` with the token's own values. Its `transfer` calls the token's `transfer` from the payer straight to the base address,
  and emits the standard `transfer` event with the id. The router stays for software that calls contracts itself.
- **The twin holds nothing.** There is one balance, and the token keeps it. So the recipient has to be approved by the token, as for any
  other payment, and the twin does not.
- **The parameter is called `to_muxed`.** The wallet in [wallets.md](../wallets.md) looks for that name before it offers an id
  ([0025](0025-wallet-rule.md)). A type that takes a muxed address is not enough.
- **The name ends in ", with customer id".** A wallet that lists both shows the same symbol and the same balance twice. The name is what
  tells them apart.
- **There is no `approve`, `transfer_from` or `burn`.** They are not needed for a payment. An allowance given to a twin would be a second
  permission next to the token's own, and a wrong one could move money.
- **The amount in the event is what arrived.** The twin compares the balance of the recipient before and after, as the router does, and
  fails when nothing arrived.
- **One twin for each token, opened by a factory.** The address follows from the factory and the token, so a recipient computes it and
  needs no list. Anyone may open it, because the code is fixed and the token is the only argument.
- **There is no administrator, no fee and no upgrade**, as in [0026](0026-deposit-addresses.md).
- **`npm run fork` pays through the twin too**, to a W and to an M address of each custom token in the atlas. The result is `twin_w` and
  `twin_m` in `atlas/routes.json`.
- **That test pays from another holder when the saved one is empty.** A holder can spend its balance after the atlas was measured. The
  payer is then an address from the token's latest transfers that still has some.

## Consequences

- `route` in `atlas/routes.json` keeps its meaning: the first of the three older ways that works. The twin is recorded next to it.
- A recipient credits `transfer` events of the twin that it computed from the factory, and of no other contract that looks like one.
- A payer signs a call to the twin with the token's `transfer` below it. A contract that only looks like a twin could ask for the same kind
  of signature and send the money elsewhere, so the address of a twin has to come from the factory.
- The limits are in [limits.md](../limits.md#the-twin-of-a-token).
