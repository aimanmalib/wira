# 0027. One question, one answer: which address to pay

- Status: accepted
- Date: 2026-12-30

## Context

The atlas says what a token does with an id, and `atlas/routes.json` says which way worked in a test. A service that takes deposits
has a shorter question: which address do I show to this customer? A wrong answer loses money, because a C address does not say which
network or which contract it belongs to.

## Decision

- **`answerAddress` in `@wira/core` answers for the command line and the API.** A test compares both outputs.
- **An address needs a proof for this token.** On mainnet that is the way in `atlas/routes.json`. On testnet it is a recorded payment
  of a sample token. Each other token is `not_measured`: the answer has no address, and the command that measures the token.
- **An address needs the contract on that network.** The code asks whether `deployments/<network>.json` has the factory or the router, in the
  build that was tested. It does not name a network. While that file is missing for mainnet, the answer has the way and no
  address, and it does not mention a testnet contract.
- **The router is never in `address`.** Tokens sent to it with a transfer would stay there. It is in `call`, with the function and the
  arguments that are known. A deposit address has its `sweep` there.
- **An M address needs its own measurement,** because the test paid W addresses only. The atlas has one for each token.
- **The token, the router and the factory are refused as recipients.** None of them could pay the money out again.
- **The API reads the files once, when it starts,** and has no limit of its own, like the atlas. An error in the question is status 400
  with a code. The command exits with 0 when it has an answer, also when that answer has no address.

## Consequences

- A deployment on mainnet needs a new `deployments/mainnet.json` and a deploy of the site, and no new code. A test runs the function
  with such a file.
- `next.config.ts` names the files for the container, because the route reads them while the site runs.
- A change to `contracts/` changes the hashes, and the addresses disappear until the new build is tested and deployed.
