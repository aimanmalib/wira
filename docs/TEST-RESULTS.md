# Test results

Measured on 29 December 2026 (UTC) at commit `c841822`, unless a row says otherwise.

## From a clean clone

`git archive` of the commit, unpacked in an empty container with an empty npm cache and 2 CPUs, then
`npm ci && npm run judge`:

| Image | Node | `npm ci` | `npm run judge` | Result |
|---|---|---|---|---|
| `node:22-slim` | 22.24.0 | 35 s | 73 s | `PASS 4/4` |
| `node:24-slim` | 24.24.0 | 34 s | 71 s | `PASS 4/4` |
| `node:26-slim` | 26.15.1 | 23 s | 47 s | `PASS 4/4` |

The runs on 22 and 24 shared the machine, the run on 26 did not.

With an endpoint that does not answer (`npm run judge -- --rpc https://127.0.0.1:9`, Node 26), the live step reports
`LIVE SKIPPED`, the result is `PASS 3/3` and the exit code is 0.

## Suites

| Suite | Command | Result |
|---|---|---|
| Unit tests | `npm test` | 253 passed in 25 files |
| Recorded measurements | `./wira verify --offline` | 7/7 give the same record; the atlas follows from its evidence |
| Atlas against mainnet | `./wira verify --sample 5` | 5/5 agree |
| All offline checks and the site build | `npm run gate` | `GATE PASSED` |
| Router demo on testnet | `npm run demo:testnet` | direct payment refused, two payments credited to one id |
| Contracts | `cd contracts && cargo test` | 18 passed at commit `2764778`: router 10, sample tokens 3 and 4, demo recipient 1. `contracts/` is unchanged since |
| Site, WebKit iPhone 13 and Chromium 1440 px | `npm run e2e --workspace @wira/web` | 43 passed in each, at commit `3ae7620` |

## Do the tests notice a mistake?

Eleven faults were put into a copy of the code behind `npm run judge` and `npm run check:numbers`, one at a time, such as
counting a failed step as passed or ignoring a wrong split between simulation and spec. The unit tests failed for each.
