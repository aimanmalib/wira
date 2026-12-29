# 0009. The atlas covers each custom token that moved

- Status: accepted
- Date: 2026-12-29
- Replaces: the limit of 10 custom tokens in [0006](0006-atlas-sample.md). Its other rules still hold.

## Context

The first atlas measured the 10 most active custom tokens. A reader could ask what the others do, and the answer was not
in the data. One scan finds few enough custom contracts to measure them all in a few minutes on public endpoints.

## Decision

- **Each custom token with a `transfer` event in the last 100,000 ledgers is measured.** `discover.custom` in
  `wira.config.json` stays as a limit against a run without end. It has to be larger than the number of contracts found.
- **The figures check refuses an incomplete atlas.** `npm run check:numbers` fails when a contract that moved was neither
  measured nor passed over, or when a window could not be read. The texts say "the custom tokens that moved", and that has
  to be true.
- **What is passed over is shown with its reason.** `sample.not_tokens` holds the transfers and the declared parameters of
  each such contract. This changes the shape of the file, so its `schema` is now 2.
- **Small tokens are counted.** `totals.small_tokens` is the number with fewer transfers than `discover.smallBelow`. The
  texts give it beside the main result.
- **Eight Stellar Asset Contracts are measured instead of three.** Their behaviour is still one implementation in the host.
- **The first atlas stays in `atlas/snapshots/`.** The demo film states its figures. `claims.snapshots` in
  `wira.config.json` names the texts that are compared with it. Its evidence files are in the Git history.

## Consequences

- A share of tokens and a share of transfers answer different questions. The texts give both.
- The table includes test tokens and tokens with one transfer. Leaving some out would need a rule about which count.
- A scan takes about four minutes. Tokens enter and leave the atlas from one scan to the next.
