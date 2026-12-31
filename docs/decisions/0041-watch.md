# 0041. A process for the recipient that can be killed

- Status: accepted
- Date: 2026-12-31
- Adds to: [0026](0026-deposit-addresses.md)

## Context

A deposit address needs somebody who calls `sweep`, and a recipient needs a list of who paid. Until now this repository had a function that
reads payments once and demos that call `sweep` once. A real recipient runs for months and is restarted, sometimes in the middle of a payment.

## Decision

- **`wira watch <list> --out <directory>`** reads the receiver, up to five tokens and the customer numbers from a file. It writes
  `payments.jsonl`, one line for each arrival, and `state.json`.
- **A payment is counted from its event, never from the `sweep` that was sent.** Whether this process, a killed one or a stranger called
  `sweep`, the factory leaves one `credited` event. Payments straight to an M or W address, through a twin and through the router are read
  the same way.
- **Payments are saved before the place in the history.** After a crash between the two, the same events are read again, and those in the
  ledger are left out by their event id. The other order could lose a payment.
- **An address that was paid is saved as "owed" together with that place,** and stays until a `sweep` succeeded or the balance is zero at a
  ledger that includes the payment. A `sweep` that is sent twice finds nothing the second time and fails.
- **A new or changed list makes every address owed once,** because one may hold money from before.
- **A gap is an error.** When the endpoint no longer has the events after the saved place, the command refuses to go on.
- **The fee has a limit,** checked on the transaction before it is signed: `watch.maxFee` stroops for one `sweep`, everything included.
- **One process for each folder.** A lock names the process. The lock of one that no longer runs does not count.
- **Testnet only,** because the factory is there.

## Consequences

- The unit test stops the process at each of its steps in turn, before and after everything that leaves it, and compares the ledger
  with the payments. `npm run demo:watch` does it once with SIGKILL and testnet.
- The transfers of the accepted tokens are read for all recipients and compared here, so the number of customers does not matter to the
  endpoint, but a very busy token means many pages.
- `examples/receiver-indexer.ts` is now `packages/core/src/deposits.ts`, because the command needs it.
