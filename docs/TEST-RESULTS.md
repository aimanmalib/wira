# Test results

Measured on 1 January 2027 (UTC). Everything ran at commit `57edb8e`, except where a row names another one.

## From a clean clone

`git archive` of the commit, unpacked in a container with an empty npm cache and a limit of 2 CPUs, then
`npm ci && npm run judge`. The three ran on shared machines, at the same time as other work:

| Node | `npm ci` | `npm run judge` | Result |
|---|---|---|---|
| 22.24.0 | 50 s | 151 s | `PASS 6/6` |
| 24.24.0 | 32 s | 151 s | `PASS 6/6` |
| 26.15.1 | 35 s | 115 s | `PASS 6/6` |

The times in the [README](../README.md#check-each-claim) are from the run on Node 22. On 31 December, at commit `06d12a7`, the two
commands together took 89, 101 and 248 seconds on the same three versions. In each run, the last step found all 39 claims in
[deployments/claims.json](../deployments/claims.json) on testnet.

With an endpoint that does not answer (`npm run judge -- --rpc https://127.0.0.1:9`, Node 26), the two steps on mainnet report
`LIVE SKIPPED`, the result is `PASS 4/4` and the exit code is 0. The step on testnet has its own endpoints and still ran.

## Suites

| Suite | Command | Result |
|---|---|---|
| All offline checks and the site build | `npm run gate`, on Node 22 | `GATE PASSED` |
| Unit tests | `npm test` | 1,186 passed in 87 files |
| Recorded measurements | `./wira verify --offline` | 9/9 give the same record; the atlas follows from its evidence |
| Atlas against mainnet | `./wira verify --sample 5` | 5/5 agree |
| Router on testnet | `npm run demo:testnet` | direct payment refused, two payments credited to one id |
| Deposit address on testnet | `npm run demo:deposit` | W address refused, two payments to a plain address credited to one id |
| Contracts | `cd contracts && cargo test --locked` | 43 passed: deposit factory 13, router 10, twin 7, twin factory 5, sample tokens 3 and 4, demo recipient 1 |
| The contracts on the code and balances of the mainnet tokens | `npm run fork` | a way to pay an id worked for 33 of the 35 tokens in this test, at ledger 66297845 |
| Site, WebKit iPhone 13 and Chromium 1440 px | `npm run e2e --workspace @wira/web` | 81 passed in each |
| GitHub action, on SolvBTC | [`wira-check`](../.github/actions/wira-check/action.yml), its script in a clean copy | `rejects` for W and M; exit code 0 with `fail-on: none`, 1 with the default |

The saved run of `npm run fork` ([routes.md](routes.md), ledger 66274153) gave the same count for each way. An earlier one, at ledger 66271049,
had 32: the saved holder of `EUTBL` had spent its balance. The test now pays from another holder in that case.

The jobs of [ci.yml](../.github/workflows/ci.yml) passed on GitHub at commit `40f7f89`, on Linux with Node 22, 24 and 26 and on macOS:
[the run](https://github.com/aimanmalib/wira/actions/runs/53143092017).

## Do the tests notice a mistake?

On 30 December, thirteen faults were put into a copy of the code, one at a time, and the unit tests of that part failed for each:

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

## More checks

Besides those in the [README](../README.md#check-each-claim):

| Claim | Command | What you should see |
|---|---|---|
| Three reference tokens refuse, tag and drop the id | `npm run judge` | SolvBTC `rejects`, XAUM `tags_id`, CPAL `drops_id` |
| The testnet contracts and transactions named here exist, and their events name these ids | `npm run judge:claims` | one line for each claim, with who answered, then `PASS` and the count |
| The list still holds on mainnet, for five random tokens | `./wira verify --sample 5` | `5/5` agree |
| A wallet's rule and the tokens differ for 13 of the 35 | `npm run compare:wallet` | both, for each token |
| The figures in these texts come from the saved measurements | `npm run check:numbers` | the number of texts that agree |
| The tokens report this supply | `npm run supply` | the four supplies in the [README](../README.md#who-needs-this), as they are now. It writes the new readings to `atlas/supply.json` |
| Three builds emit nearly all of these transfers | `./wira stats --json` | `builds`: each code hash with its tokens, transfers and verdicts |
| Transfers of XLM and USDC carry deposit tags | `./wira demand` | the share in the latest transfers now, in about half a minute |
| Many payers pay one account without an id | `npm run demand:fan-in -- --check` | the saved count again, at its own ledgers, and who opened 40 of the payers, in about a minute, while the endpoints keep them (seven days) |
| New repositories name these addresses | `npm run demand:github` | the two GitHub searches now; the numbers change from day to day |
| Any site can ask the API | `curl -sD - -o /dev/null https://wira.sasateguh.com/api/atlas.json` | `access-control-allow-origin: *` |
| The command runs without a clone, and without the npm registry | `npm run pack:cli` | `9/9` recorded results and the answer for one address request, from an empty folder, then `dist/wira-1.1.0.tgz` and its sha256 |
| The Stellar CLI finds the plugin | `stellar plugin ls`, with the `PATH` from [How to run](../README.md#how-to-run) | `wira` in the list |
| The change makes a token accept and name the id | `npm run compare:testnet` | the first sample token `rejects`, the second `tags_id`, then a payment credited to its id |
| The site pays a deposit address on testnet | `curl -N -X POST https://wira.sasateguh.com/api/demo/deposit` | one line for each step: `refused`, `address`, then `paid` and `credited` twice, with new transactions |
| The router pays a token that refuses W, and names the customer | `npm run demo:testnet` | the direct payment refused, then two payments credited to one id |
| A recipient can be killed and lose nothing | `npm run demo:watch` | six payments, a real process ended with SIGKILL and started again, then the ledger next to the balances |
| The site runs the router too | `curl -N -X POST https://wira.sasateguh.com/api/demo/router` | one line for each step: `refused`, then `routed` with a new transaction |
| The rules of the router and the sample tokens hold | `cd contracts && cargo test` | passing tests; needs Rust |
| The recorded testnet run took place | [onchain.md](onchain.md) | links to each transaction |
