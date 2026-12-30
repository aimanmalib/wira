# 0032. The twin next to the other ways, in each answer

- Status: accepted
- Date: 2026-12-31

## Context

The twin ([0031](0031-token-twin.md)) works in the test for tokens that have another way too. `route` in the answer names one way, and
services may already read it.

## Decision

- **The answer has a new field `twin`, and `route` keeps its meaning.** The two are separate offers: a deposit address is for a payer who
  can only send to an address, the twin is for a payer who can add a token. The router stays in `call`, for software that calls
  contracts itself.
- **The rules of [0027](0027-address-answer.md) hold for it.** It needs a proof for this token: the test with a W and an M address, or on
  testnet the recorded payment. The addresses need the factory on that network, in the tested build. Until then the field says that the
  twin is not there and holds no address, not even the M address, because paid with the token itself that address can lose the id.
- **`schema` stays 1.** No release had this answer yet.
- **The memo is offered for an account only,** and as text. It works in a wallet that turns it into an M address, so the
  documentation says that a memo on its own does not reach the contract.
- **The answer does not ask whether the twin is open.** It reads files only. A payment to a twin that is not open fails and moves nothing, and
  `open` can be called again without harm, so the factory is in the answer.
- **The saved addresses come from the deployed factory.** `npm run deploy:testnet` asks `twin_of` for three contracts and writes
  `fixtures/twin-addresses.json`. The unit tests compute them again, and a live test asks again.
- **The demo pays an account.** An M address is what a wallet accepts for a contract token, and the recipient is the deployer's account,
  whose address is already public.

## Consequences

- A recipient names the factory and the network, and the example indexer computes the twins of the tokens it accepts. It ignores each other
  twin, also one that a second copy of the factory opened.
- With a factory in `deployments/mainnet.json` the addresses appear without new code. A test runs the function with such a file.
