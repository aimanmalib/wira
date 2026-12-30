# 0025. A wallet's rule next to the measurements

- Status: accepted
- Date: 2026-12-30

## Context

The README listed four public issues to show who needs this. The wallet built by the Stellar Development Foundation says
more: it has to decide, for each custom token, whether a payment can carry an id. Its source is public.

## Decision

- **The rule is written again, not copied.** `packages/core/src/wallet.ts` asks one question of the saved contract spec: does
  `transfer` have a parameter with the name in `wallet.parameter` of `wira.config.json`. The links go to the commit that was
  read, so a later change in the wallet does not change what the text says.
- **`docs/wallets.md` and its section in the README are generated.** `npm run compare:wallet` prints the comparison, and
  `-- --save` writes the texts. Both read files of this repository only. `check:numbers` fails when they differ.
- **A verdict that no simulation confirmed counts neither for nor against the rule.**
- **Real transfers were read for ids.** `npm run demand:custom` reads the ledgers of the atlas again and writes
  `atlas/custom-tags.json`. The number of transfers for each token has to be the one in the atlas. A token that drops
  the id leaves no trace of it in the event, so for those the signed transactions are read as well. There was no id in any
  of them, and `docs/limits.md` says so.
- **The four issues were replaced** by two projects that leave custom tokens out and say why.

## Consequences

- A new scan needs `npm run demand:custom` and `npm run compare:wallet -- --save`.
- The app itself was not tested. Each text that names the wallet says so.
