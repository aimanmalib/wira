# 0029. The supply of each token, and labelled tokens first

- Status: accepted
- Date: 2026-12-30

## Context

Most custom tokens of the atlas are small, and the table did not help a reader to tell a fund from an experiment. The number of
transfers says how busy a token is, not how much of it exists.

## Decision

- **The token is asked.** `npm run supply` simulates `total_supply`, or the name in `supply.functions` of `wira.config.json` that the
  token uses for it, and `decimals`. Functions that mean something else, such as `max_supply`, are not in that list.
- **It is a file of its own,** `atlas/supply.json`, with the ledger of each reading. A simulation answers for the latest ledger only, so
  it cannot give the supply at the ledger of the atlas. The atlas does not change.
- **No answer is shown as "not reported".** An endpoint that cannot be reached is an error instead.
- **Nothing is added up or converted.** The tokens are in different currencies.
- **Labelled tokens come first,** then the order is by transfers. The label is the entry in the public directory. A token without one
  stays in the table and says "no public label", also when its own name mentions an issuer: anyone can choose a name.
- **The figure for the platform comes from RWA.xyz,** with a link and the day it was read. It is not computed from these supplies.

## Consequences

- `docs/supply.md` and one sentence of the README are generated. `check:numbers` fails when either differs from the file.
- The generated `docs/findings.md` keeps its order by transfers.
- A new scan needs `npm run supply`.
