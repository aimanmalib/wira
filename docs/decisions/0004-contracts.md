# 0004. The router and the two demo contracts

- Status: accepted
- Date: 2026-12-29

## Context

A token whose `transfer` takes `Address` cannot be paid to an M or W address: the host refuses the argument before the
token runs. The payment still works to the base address, but then the id is lost.

## Decision

- **`router` has one function**, `pay(token, from, to, amount)`. It calls the token's `transfer` from the payer to the
  base address and publishes the id in a `routed` event. It has no storage, administrator or upgrade path.
- **The event carries the measured amount**: the growth of the recipient's balance, not the amount the caller asked for.
  A token that keeps a fee reports what arrived. If nothing arrived, the whole payment fails.
- **The payer signs all four arguments**, id included, and the token transfer below them.
- **The event is named `routed`, not `transfer`**, because explorers count `transfer` events as token movements.
- **The router refuses itself as a destination** (`RouterIsDestination`). Nothing could move those tokens out again.
- **`sample-legacy-token` is a mock** with open minting. It has `transfer`, `balance` and the labels, but no allowances
  or burn, so it is not a complete SEP-41 token. The demo only needs a token that refuses W.
- **`omnibus-demo` only provides an address** to put behind W addresses. It cannot move what it receives, so the demo
  sends it test tokens only.

## Consequences

- A recipient has to read `routed` events from a router id it knows, for tokens it accepts. A dishonest token can
  report any balance it likes, so an event is worth as much as the token in it.
- A payment to oneself fails with `NothingReceived`, because no balance grows.
- The router cannot be changed. A fix means a new contract with a new id.
- `fixtures/own-wasm/` holds the three builds and their SHA-256 sums. `stellar contract build` (CLI 30.1.0) makes them
  from `contracts/`. The bytes also depend on the Rust version, which each file records in its metadata.
