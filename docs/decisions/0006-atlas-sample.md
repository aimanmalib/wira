# 0006. How the atlas chooses and counts tokens

- Status: accepted; the limit of 10 custom tokens is replaced by [0009](0009-token-census.md)
- Date: 2026-12-28

## Context

The atlas makes a public statement about "active tokens". A reader has to be able to see how they were chosen, how
complete the count is, and which part of the result rests on the contract spec alone.

## Decision

- **Activity is counted, not assumed.** `wira scan` reads the `transfer` events of the last 100,000 ledgers in windows
  of 1,000. Custom tokens emit three topics and asset contracts four, so each group is counted with its own filter.
- **A window counts only when it was read to its end.** The cursor of the answer shows the last ledger read. A full page
  is split in two. A window nobody could read goes to `windows_failed`, and `npm run check:numbers` then refuses
  sentences about "every" or "all" tokens.
- **The totals describe the 10 most active custom tokens.** Contracts whose `transfer` is not that of a fungible token
  are passed over and listed in `sample.not_tokens`. Tokens added by hand in `atlas/seeds.json` are measured too, but they
  are in the totals only when their own activity puts them there.
- **Asset contracts are counted in 20 windows of 5 ledgers.** They emit far more transfers, and their behaviour is one
  implementation in the host. Three are measured to show it. Their counts cannot be compared with those of custom tokens.
- **An asset can be active without a contract.** Classic payments emit transfer events under the address reserved for the
  asset, even when nobody deployed it. There is nothing to call, so it goes to `sample.not_deployed`.
- **Only accounts and contracts are tried as payers.** A liquidity pool or claimable balance can receive a transfer, but
  it cannot be the payer in a call.
- **Every row keeps its evidence** in `atlas/evidence/`. `wira verify --offline` derives the rows and the totals again.
- **A live comparison allows for a lost payer.** When a saved payer no longer works, another one is searched. If none is
  found, a simulated verdict and the matching spec verdict count as `consistent`, and the row is printed with both.
- **Figures in texts are checked by pattern.** Counts such as "5 of 10", splits such as "3 confirmed by simulation",
  percentages and ledger numbers in the files listed under `claims` in `wira.config.json` have to occur in the atlas. `docs/findings.md` is generated.

## Consequences

- The sample is small, and a token near the end of the list has few transfers. The table shows the number for each.
- Activity favours tokens that move often. It says nothing about value held or number of holders.
- `share_of_transfers_rejecting` divides by the transfers of all custom contracts seen, including the ones not measured.
- The pattern check does not understand a sentence. It catches a stale or mistyped figure, not a wrong description.
- Project labels come from the Stellar Ecosystem DB, edited by hand in `atlas/labels.json`. A token without one is shown
  by symbol and address.
