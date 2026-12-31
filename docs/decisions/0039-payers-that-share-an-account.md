# 0039. The gap is shown with payers that share one account

- Status: accepted
- Date: 2026-12-31
- Adds to: [0036](0036-exchange-payments.md)

## Context

0036 shows that exchanges depend on a memo or an id, and that no exchange address received a custom token. That leaves a
question open: does anybody take custom tokens from many payers at one address today?

## Decision

- **`npm run demand:fan-in` reads each transfer of the 35 custom tokens in 100,000 ledgers** and groups them by who was paid. It
  counts different payers, transfers, and transfers with an id. `atlas/fan-in.json` holds the addresses with 10 or more payers;
  the limit is `fanIn.payers` in `wira.config.json`.
- **The same read answers the question about exchanges.** The sentence that none of their addresses received a custom token comes
  from this file, and is no longer a constant in the code.
- **The saved count covers the 100,000 ledgers before ledger 66281156,** the ledger of `atlas/exchanges.json`, so that both counts
  describe the same time. It holds the 38,540 transfers that 0036 names.
- **The sentence is about the account with the most payers.** One contract has more, 1,761, and the table lists it. A contract
  knows who paid when the payer calls it. An account sees only the payment.
- **No share of all transfers is given.** One pool received 13,053 of them, so a share would describe that pool.

## Consequences

- The count shows many payers and one account. It does not show who owns the account, or that a payment could not be matched.
- `-- --check` works while the endpoints keep the ledgers, about seven days. After that it ends with an error, and the command
  without it counts the latest ledgers.
