# 0017. The first screen shows a result

- Status: accepted; what opens the page is replaced by [0028](0028-answer-first.md)
- Date: 2026-12-30

## Context

The first screen stated how many tokens refuse a muxed address, next to an empty form. A visitor had to press something
and wait up to 30 seconds to see a payment fail.

## Decision

- **A result is open from the start.** The panel shows one token of the atlas: `featured` in `apps/web/site.config.json`.
  The build stops if that token is not in the atlas. "Measure again now" asks `/api/check` for the token on show.
- **The panel says where a result comes from**: the atlas, a new measurement, or a kept answer, each with its ledger.
- **A failed check leaves the last result in place** and explains the failure next to the button that was pressed.
- **The title counts the tokens that can carry an id.** Below it every custom token is drawn once, with its sign from the
  atlas, in the row of its result. Tokens under none of the three results are named in the note.
- **The rows show the W result.** When the M figures differ, the title, the note and the share card give both.
- **The menu opens a view of the atlas** through `#atlas` and `#by-build`. On phones it is a `details` element that works
  without JavaScript.

## Consequences

- This replaces the title described in [0007](0007-site.md). The rest of that decision stays.
- A new scan can change which tokens are active. If the featured token drops out, choose another one in the config.
