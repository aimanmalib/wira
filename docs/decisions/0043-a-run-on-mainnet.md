# 0043. A run on mainnet with contracts that are not deployed there

- Status: accepted
- Date: 2027-01-01
- Adds to: [0026](0026-deposit-addresses.md), [0031](0031-token-twin.md)

## Context

`npm run fork` shows that the contracts work with the real tokens. It needs Rust and minutes, and it runs in a local host with a copy of
the state. The contracts are on testnet only, so nobody could try them with a mainnet token without repeating that.

## Decision

- **`wira try <token>` asks a public RPC node to simulate one transaction.** Inside it a multicall that is on mainnet
  ([Stellar Router](https://github.com/Creit-Tech/Stellar-Router-Contract), `exec`) makes 20 calls in order.
- **The first six put the contracts there.** The open part of the [Stellar Registry](https://github.com/stellar-registry/contracts)
  takes in the four builds of `fixtures/own-wasm`, then creates the two factories from them. The other calls pay one unit in each way and
  read the balances before and after. The node discards all of it.
- **A payment may fail, the setup may not.** Each later call may fail without stopping the rest, so one answer covers all the ways.
- **The same evidence as everywhere:** the balance of the recipient grew, and an event of the token, the factory or the twin holds the id.
- **The payer is an address that holds the token now,** found from recent transfers or from the atlas. The recipients are those of the
  atlas, because a token with approved holders accepts no others.
- **No address of a contract in this run is printed.** They exist inside the call only, and money sent there would be lost.
- **`--all` compares each token with `atlas/routes.json`.** The two ran on different software, so a difference is an error. A token that
  nobody holds cannot be tried, and it agrees only with a test in which no payment worked.
- **`npm run judge` runs it,** as a step that needs the network.

## Consequences

- The two carrier contracts belong to other teams. If one changes or stops, the command fails and `npm run fork` still works. Both are in
  `wira.config.json`.
- The node notes whose signature each payment needs, and checks none. The command prints who that is: only the payer.
- The transaction is about 13 kB because it holds the builds. The node limits what one simulation may use, so each token is its own call.
