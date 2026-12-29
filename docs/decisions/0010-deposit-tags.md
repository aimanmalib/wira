# 0010. Demand is measured as deposit tags on XLM and USDC

- Status: accepted
- Date: 2026-12-29

## Context

The atlas shows which tokens cannot carry an id. A reader can ask whether anyone needs one. Custom tokens cannot answer
that, because the tokens that refuse a muxed address emit most of their transfers. XLM and USDC accept a memo and a muxed address.

## Decision

- **`wira demand` reads the latest 5,000 `transfer` events of each asset** and counts those with `to_muxed_id`. The number
  and the assets are in `wira.config.json`.
- **The texts say "deposit tag (memo or muxed id)".** The network writes a memo and a muxed id into the same field, and a
  number can be either. Calling them all muxed ids would be wrong.
- **The count is tied to a ledger.** `--ledger` reads back from the same place, so the saved count can be repeated while
  the endpoints keep the events, about seven days. It exits with 1 when the result differs.
- **The README holds the generated sentence word for word.** `check:numbers` compares it, because a comparison of figures
  alone would accept the share of one asset for the other.

## Consequences

- The share moves with the hour: rewards and other batches also write memos. The texts say so, and give the ledger.
- An asset with too few transfers in the ledgers searched is an error, not a smaller count.
