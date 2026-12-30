# 0020. The guide for token teams

- Status: accepted
- Date: 2026-12-30

## Context

The atlas tells a token team that its token refuses an id or drops it. The two sample tokens show the change, but a reader
had to compare two files by hand, and nothing said what the change does to existing callers.

## Decision

- **The diff is computed from the two source files**, in `packages/core/src/source-change.ts`. The site computes it while it
  is built. `docs/fix.md` holds a copy, and `check:numbers` fails when the copy differs.
- **Names, the opening comment and the unit tests are left out of the diff.** The two contracts have different names, and
  those lines would hide the four that matter. The list of renames is explicit, so any other difference shows up, and a
  test applies the diff to the first contract and expects the second.
- **The two reports in the guide are the saved measurements**, in the format of `wira check`, so they carry the ledgers in
  `fixtures/testnet`. `check:numbers` accepts these two testnet ledgers besides those of the atlas.
- **The recorded payer keeps a balance.** `compare:testnet` used to send everything it had minted, so the recorded command
  for the second token could no longer pay. It now mints twice the amount, and measures once more after the payment. Both
  tokens were recorded again.
- **The guide says what it is not**: not an audit, not a token to copy, and no upgrade was tried. No token team was
  contacted.

## Consequences

- The container build gets the two source files, although `contracts` is otherwise left out of it.
- A new change in `sample-muxed-token` needs a sentence for each hunk on the page. A test compares the two.
