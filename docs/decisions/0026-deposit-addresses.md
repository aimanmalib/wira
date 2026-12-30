# 0026. A plain address for each customer

- Status: accepted
- Date: 2026-12-30

## Context

A token that refuses a W address can be paid through the router, but then the payer has to call the router. Most wallets
and exchanges only send a token to an address. A customer can do that when the address itself says who they are.

## Decision

- **The address is computed from the factory, the base address and the id.** A Soroban contract address follows from its deployer
  and a salt, and the salt here is the SHA-256 of the base address and the id. So the address is known before anything
  is deployed, stays the same for each later payment and needs no list on chain. A server can compute it without a
  node. `fixtures/deposit-addresses.json` holds four of them, which the contract test compares.
- **Anyone may call `sweep`.** The money can only go to the base address, which is set when the small contract is deployed and
  is part of the salt. An open call means that a recipient can let any service do the work, and nobody can hold the money
  back.
- **There is no administrator, no fee and no upgrade.** A key that could change the destination would have to be trusted with each
  deposit. A fix means a new factory, and the old addresses keep working.
- **Only the factory can empty an address**, so that each movement leaves a `credited` event with the id and the measured
  amount. An empty address is not deployed and not credited.
- **The builds are tested on the real tokens.** `npm run fork` runs them in a local host that reads the code and balances of each
  custom token in the atlas from public RPC. It assumes the payer's signature, takes every signature away before `sweep`, and
  fails when it disagrees with the atlas. The result is `atlas/routes.json`, and `docs/routes.md` is written from it.
- **`fork` is a package outside the default ones**, so `cargo test` needs no Stellar RPC.

## Earlier work

The idea is not new. Deposit addresses that are computed first and deployed later are an old pattern on other chains, for example
with [`CREATE2`](https://eips.ethereum.org/EIPS/eip-1014) on Ethereum. On Stellar,
[Kite](https://github.com/Kite-01/server/blob/e247c75872d5b630b7fc0c6cbc04a1d60f90e1ca/README.md?plain=1#L77) gives each payment its own
contract at an address derived before anything is deployed. What this repository adds is an address that stays the same for each
customer, and a test of which tokens can be moved out of one.

## Consequences

- A deposit address may only be shown for a network that has the factory, and for a token with the way `deposit` in
  `atlas/routes.json`. Money sent to any other one could stay there.
- Some tokens pay only addresses they know. They refuse a new address, and the router stays the way for them.
- `depositAddress` in `@wira/core` repeats the computation in TypeScript. It takes the network and the factory as arguments and has
  no default for either, so no caller gets an address for a network by accident.
- `npm run demo:deposit` runs on testnet with a customer, a recipient and a third account that calls `sweep`, and stops when the
  factory gives another address or something exists there before the first payment. The code is in
  `packages/core/src/deposit-demo.ts`, the way [0013](0013-router-button.md) did it, so the site can run the same steps.
- A change to `contracts/` changes the hashes, so `npm run fork` and `npm run routes` have to run again.
