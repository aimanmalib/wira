# 0021. A newer axios under the Stellar SDK

- Status: accepted
- Date: 2026-12-30

## Context

`npm audit` reported two packages with severity "high", both for one cause: `@stellar/stellar-sdk` 17.5.0, the newest
version, names `axios` 1.20.0 exactly, and two advisories cover `axios` up to 1.21.1
([GHSA-6746-99mh-37fc](https://github.com/advisories/GHSA-6746-99mh-37fc),
[GHSA-26pv-57r2-4g6r](https://github.com/advisories/GHSA-26pv-57r2-4g6r)). `npm audit fix --force` would move the SDK back
to 15.0.0.

## Decision

- **`overrides` raises `axios` to 1.22.0, under the SDK only.** It is the first version outside the range of both
  advisories. The SDK itself stays at 17.5.0.
- **The live tests decide whether the pair works.** The SDK was published with another `axios`, so `npm run test:live` has
  to pass with this one: it reads mainnet and runs the router demo on testnet.
- **CI does not run `npm audit`.** A new advisory would turn an unchanged commit red.

## Consequences

- When the SDK names 1.22.0 or later itself, the override can go.
- `npm ci` in a clone, in the container and in the GitHub action installs the same `axios`, because all three use this
  lock file.
