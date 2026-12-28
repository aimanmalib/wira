# 0003. Live measurement and replay

- Status: accepted
- Date: 2026-12-28

## Context

A check has to work without keys or funds, over public RPC endpoints that rate limit and differ in what they offer.
A reader also has to be able to test the logic without a network.

## Decision

- **Four simulations per payer.** 1 unit to C, to W (the same C with an id), to G, and to M (the same G with an id).
  Each plain and muxed pair goes to one endpoint, back to back. The source account is a random key that is never funded.
- **Probe destinations belong to the network.** C is the native asset contract and G is the root account, both
  derived from the network passphrase and written in `wira.config.json`. G has to exist: a classic asset cannot be
  paid to a missing account.
- **The payer is a recent recipient** of the token's `transfer` or `mint` events, newest first. The first one that can
  pay both probes is used. If nobody can, the failed control of the best candidate is kept and the spec decides.
- **`queryEvents` first, `getEvents` as the fallback.** `queryEvents` reads newest first, but two of the four mainnet
  endpoints did not offer it on 2026-12-28. The fallback covers one window of 2,000 ledgers.
- **Endpoints take over from each other.** 15 s limit per request, at most 2 at once, pauses that double, and the
  next endpoint after each failure. A method one endpoint lacks is asked elsewhere.
- **The record is derived from saved evidence.** A live check collects parsed evidence and then calls
  `recordFromEvidence`. `wira check --save` writes both, and `wira verify --offline` derives the record again.
- **`ledger` is a field of each record**, because the tokens of one atlas are not measured at the same ledger.

## Consequences

- `fixtures/` holds the `transfer` signature and simulation answers only. Contract code is read in memory and dropped.
- Offline replay proves that the verdict follows from the recorded answers. It does not prove what the network says
  now; `npm run test:live` and `wira check` do.
- A holder can spend its balance, so an old `--holder` may stop working. Without the option a new one is searched.
- A token without a transfer or mint in the RPC retention window (about seven days) gets a verdict from its spec only.
