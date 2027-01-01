# 0046. Who opened the account with the most payers

- Status: accepted
- Date: 2027-01-01
- Adds to: [0039](0039-payers-that-share-an-account.md)

## Context

0039 counts the payers of one account and says that the count does not show whose account it is. Public data says more. Horizon
keeps the operation that opened an account, and the StellarExpert directory gives names to some accounts.

## Decision

- **`npm run demand:fan-in` looks up who opened the account with the most payers,** and who opened 40 of those payers.
  `atlas/fan-in.json` keeps the 40 addresses, so that anyone can look at them after the endpoints drop the ledgers of the count.
- **The payers are picked by a hash of a seed and the address.** The same list gives the same 40. The number and the seed are
  `fanIn.sample` and `fanIn.seed` in `wira.config.json`.
- **The opener is the funder of `create_account`,** which is not always the first operation. A sponsored account starts with
  `begin_sponsoring_future_reserves`.
- **The texts come from the saved answer.** If fewer than all 40 have the same opener, they give the number and do not say that
  the owner can tell the payers apart. If an endpoint does not answer, the field is `null` and no text says it.

## Consequences

- The README no longer leaves open whose account it is. It also says that this owner can tell its payers apart.
- A name in the directory is what StellarExpert says, not a statement by the owner. `docs/limits.md` says so.
- The lookup says nothing about why the payments were made, or about the other payers.
