# 0011. Interest in the addresses is counted with two GitHub searches

- Status: accepted
- Date: 2026-12-29

## Context

The README says who needs the atlas. The deposit tags of [0010](0010-deposit-tags.md) show that payments name their owner,
but not that anyone builds with muxed addresses now.

## Decision

- **`npm run demand:github` asks GitHub's public repository search** how many repositories created since 14 December name
  "muxed", and how many "W address", next to "stellar" in the README. It needs no key. The searches are in `wira.config.json`.
- **The saved file keeps the query, its link and the day.** A reader can open the same search. The number then differs,
  because repositories are added, removed and changed.
- **An incomplete answer is not a count.** GitHub can stop a slow search early. The command asks again, and fails if no
  complete answer comes. When GitHub refuses more searches, it waits for the time GitHub names.
- **The texts say "with these words in the README"**, not "needs Wira".

## Consequences

- `check:numbers` compares every "N repositories" in the texts with the saved counts, and the README holds the generated
  sentence word for word.
- The four public issues are in `apps/web/site.config.json`. A test compares them with the README.
