# Security

## Reporting

Please do not open a public issue. Use
[private vulnerability reporting](https://github.com/aimanmalib/wira/security/advisories/new). It reaches only the maintainer.

## What this project holds

- `wira` and the site need no key and ask for none. On mainnet they only read and simulate.
- `npm run demo:testnet` makes a testnet key in memory. It is neither printed nor saved.
- `npm run deploy:testnet` reads a testnet key from the environment. No key belongs in this repository.

## Dependencies

`package-lock.json` fixes each version. `overrides` in `package.json` raises `axios` above the version that the Stellar SDK
names, because of two published advisories. The reason and the checks are in
[decision 0021](docs/decisions/0021-axios-override.md).

## The contracts

The router has not been audited and is deployed on testnet only. It holds no funds and has no administrator, storage or
upgrade path. What a recipient has to trust is described in [docs/limits.md](docs/limits.md).
