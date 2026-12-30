# Test results

Measured on 30 December 2026 (UTC) at commit `9f6168b`.

## From a clean clone

`git archive` of the commit, unpacked in a container with an empty npm cache and a limit of 2 CPUs, then
`npm ci && npm run judge`. The three ran one after the other, while other work shared the machine:

| Node | `npm ci` | `npm run judge` | Result |
|---|---|---|---|
| 22.24.0 | 17 s | 113 s | `PASS 4/4` |
| 24.24.0 | 23 s | 102 s | `PASS 4/4` |
| 26.15.1 | 20 s | 83 s | `PASS 4/4` |

The shorter times in the [README](../README.md#check-each-claim) are from another run on the same day.

With an endpoint that does not answer (`npm run judge -- --rpc https://127.0.0.1:9`, Node 26), the live step reports
`LIVE SKIPPED`, the result is `PASS 3/3` and the exit code is 0.

## Suites

| Suite | Command | Result |
|---|---|---|
| All offline checks and the site build | `npm run gate`, on Node 22, 24 and 26 | `GATE PASSED` on each |
| Unit tests | `npm test` | 705 passed in 62 files |
| Recorded measurements | `./wira verify --offline` | 9/9 give the same record; the atlas follows from its evidence |
| Atlas against mainnet | `./wira verify --sample 5` | 5/5 agree |
| Router on testnet | `npm run demo:testnet` | direct payment refused, two payments credited to one id |
| Deposit address on testnet | `npm run demo:deposit` | W address refused, two payments to a plain address credited to one id |
| Contracts | `cd contracts && cargo test --locked` | 32 passed: deposit factory 13, router 10, sample tokens 3 and 4, demo recipient 1, and the test below 1 |
| The contracts on the code and balances of the mainnet tokens | `npm run fork` | a way to pay an id worked for 32 of the 35 tokens in this test, at ledger 66271049 |
| Site, WebKit iPhone 13 and Chromium 1440 px | `npm run e2e --workspace @wira/web` | 52 passed in each |
| GitHub action, on SolvBTC | [`wira-check`](../.github/actions/wira-check/action.yml), its script in a clean copy | `rejects` for W and M; exit code 0 with `fail-on: none`, 1 with the default |

The saved run of `npm run fork` ([routes.md](routes.md), ledger 66274153) is a later one and has 33 of the 35 in the same test. It pays
from another holder when the saved one has spent its balance, which is why `EUTBL` was missing at ledger 66271049. It also has the twin
contracts, which are newer than the suites above. With their 12 tests, `cargo test --locked` has 43 passed besides the mainnet test.

The jobs of [ci.yml](../.github/workflows/ci.yml) were run by hand in Linux containers. The macOS job has not run yet.

## Do the tests notice a mistake?

Thirteen faults were put into a copy of the code, one at a time, and the unit tests of that part failed for each:

| Part | Faults |
|---|---|
| Verdicts | report a refusal as a dropped id; accept another id than the one sent |
| Ways to pay | count a payment that lost its id; accept a token listed twice |
| Deposit addresses | write the id in the other byte order; allow the factory as the recipient |
| Answer for a customer | give an M address that was not measured; give an address for a token that was not tested |
| Address format | accept an id that does not fit in 64 bits |
| Wallet comparison | turn the comparison round |
| Supply | accept a negative supply |
| Figures in the texts | accept a count that is not in the atlas |
| `npm run judge` | skip a failed offline step |
