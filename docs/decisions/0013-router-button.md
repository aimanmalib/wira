# 0013. The router demo also runs from a button on the site

- Status: accepted
- Date: 2026-12-29

## Context

The refused payment and its way through the router could be repeated only from the command line. A reader without Node
saw a recorded run.

## Decision

- **One code path.** `packages/core/src/router-demo.ts` runs the steps for `npm run demo:testnet` and for
  `POST /api/demo/router`. It has its own entry, `@wira/core/router-demo`, so the page does not load the Stellar SDK.
- **The scenario is fixed.** The endpoint answers 400 to a body or a query. The mock token, the router, the receiver
  and the amount come from the repository.
- **The server signs with a new test key for each run.** Friendbot funds it. The key stays in memory, and only the
  message of an unexpected error is logged.
- **The answer is one JSON object a line**, sent when its step is done. `no-transform` keeps proxies from holding the
  lines back to compress them.
- **Limits are in `wira.config.json` under `routerDemo`:** runs at the same time, places in the queue, runs an hour for
  one visitor and for the site, and the time for one run. `enabled: false` removes the section and the endpoint.
- **A place is held until the last request of its run has ended**, also after a timeout or when the visitor has left.
  Someone who leaves the queue does not use up a run.
- **When testnet or friendbot fails, the page shows the run saved in `deployments/`**, labelled "Recorded run" with its
  date. Live and recorded steps are never mixed.

## Consequences

- The counters are in the memory of one server process. A restart clears them, and a second process would have its own.
- Each run leaves a small test account and some mock tokens on testnet.
