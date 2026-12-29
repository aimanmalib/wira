# 0012. Tokens are also shown by the code they run

- Status: accepted
- Date: 2026-12-29

## Context

A count of tokens gives each token the same weight. Many custom tokens run the same contract code, so the number of
different programs behind the atlas is smaller than the number of tokens.

## Decision

- **A build is one `wasm_hash`.** The network stores this hash for each contract, and the atlas already holds it.
- **The groups are computed, not stored.** `groupBuilds` derives them from the atlas for `./wira stats --json`,
  `docs/findings.md` and the site, so they cannot disagree with the rows.
- **A project is named only when a label names it.** The other tokens of the build are counted as unlabelled.
- **Different verdicts inside a build are shown.** Settings or storage can change what the same code does. The texts and
  the site then list each verdict. A spec-only verdict beside a simulated one is not a contradiction.
- **The number of builds named in the texts** is `builds.busiest` in `wira.config.json`.

## Consequences

- `check:numbers` compares "N builds" in the texts with the atlas, and the README holds the generated sentences.
- The switch on the site is a pair of radio buttons and CSS. It works without JavaScript.
