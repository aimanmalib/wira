# 0033. The panel shows two ways, by where the customer pays from

- Status: accepted
- Date: 2026-12-31

## Context

The panel of the first screen ([0028](0028-answer-first.md)) named one way for each token: an address, a plain address for each
customer, or the router. The answer now also has the twin ([0032](0032-twin-in-answers.md)). The router needs software that calls
contracts, so it is of no use to a person with a wallet.

## Decision

- **Two ways, each with the place the customer pays from.** From a wallet: the twin of the token. From anywhere: a plain address for each
  customer. A token that refuses a new plain address has the first way only.
- **A token that keeps the id has neither.** Its M or W address is enough, although a twin works for it too.
- **The router is one line,** under the token whose `route` names it.
- **Each way says on its own that it is not on mainnet yet,** and links to where it worked on testnet: a recorded payment for the
  twin, the button of the page for the plain address.
- **The twin shows two values in the order they are used:** the contract to add to the wallet, then the address to send it to. The warning
  not to pay that address with the token itself stands next to it.
- **The panel says that no wallet was tried yet.** That stays until one was.
- **`GET /api/healthz` reads no RPC endpoint.** Those are public services of others, and their outage is not one of the site.

## Consequences

- With the factories in `deployments/mainnet.json` both addresses appear. An end-to-end test shows the panel with the answer for the
  testnet token.
- The table of the atlas names the twin for the tokens with route `router`. A test keeps that true: each token that needs a contract of Wira
  has a twin that worked.
