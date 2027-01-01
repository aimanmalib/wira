# 0045. The contract reference is written from the builds

- Status: accepted
- Date: 2027-01-01

## Context

Someone who wants to call the contracts had to read five Rust files to learn who signs, what an event holds and what an error code
means. A page written by hand would fall behind the code.

## Decision

- **`docs/contracts.md` is generated.** Names, types and most descriptions come from the spec inside each build in `fixtures/own-wasm`, which is the
  code on testnet. `npm run docs:contracts` writes the page, and a unit test compares it with the builds.
- **What a spec does not hold comes from the Rust source:** who signs, which function publishes an event, and which one returns an error.
  The generator looks for `require_auth`, the event and the error in the body of each function and of the private functions it calls. It
  stops when it finds no user for an event or an error.
- **The examples are commands of the Stellar CLI that ran.** `npm run demo:contracts` runs the text of the page with a new key in a
  temporary folder, and `-- --record` saves the answers and the RPC record of each transaction. The page cannot show a command that differs from the
  recorded one.
- **The commands name a key and never hold it.** `stellar keys generate` makes one, and friendbot pays for it.

## Consequences

- `flush` has no command of its own. Only the factory may call it, and `sweep` does.
- The recorded transactions are not in `deployments/claims.json`: that list is for what the README, the site and `docs/onchain.md` state.
- Every reader who runs the examples pays the same customer number. If two do it in the same seconds, one `sweep` moves both payments and
  its amount is higher than on the page. The next run gives the usual answer.
