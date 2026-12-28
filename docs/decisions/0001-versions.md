# 0001. Versions and workspace layout

- Status: accepted
- Date: 2026-12-28

## Context

Wira has a TypeScript part (measurement engine, command line tool, web page) and a Rust part (Soroban contracts).
W addresses arrived with Protocol 30 (CAP-84), so every Stellar dependency has to be a Protocol 30 release.

## Decision

| Tool | Version | Why |
|---|---|---|
| Node.js | 22.12 or later, 22 in `.nvmrc` | `@stellar/stellar-sdk` 17.5.0 requires 22.12 |
| `@stellar/stellar-sdk` | 17.5.0 | latest stable; the Stellar versions page lists 17.4.0 for Protocol 30 on mainnet |
| TypeScript | 5.9.3 | the same compiler the web page template uses, so one version covers the repository |
| vitest | 5.1.2 | unit tests |
| `soroban-sdk` | 30.x | `MuxedAddress` accepts W addresses |
| Stellar CLI | 30.1.0 | `soroban-sdk` 30 contracts are built with `stellar contract build` |

npm packages are pinned exactly and `package-lock.json` is committed.

- npm workspaces: `packages/core` holds the logic, `packages/cli` is a thin shell over it.
- RPC endpoints, timeouts and the probe id live in `wira.config.json`, not in code.
- `packages/core/src/strkey.ts` uses the SDK for base-32 and checksums and is tested against the SEP-23 vectors for G, M and W.
- `scripts/gate.sh` needs npm but no Stellar RPC. Tests that need an RPC are named `*.live.test.ts` and run separately.

## Consequences

- A protocol upgrade means changing the SDK pins and running the tests again.
- Ids are `bigint` everywhere. A JavaScript number cannot hold every 64-bit id.

Sources: <https://developers.stellar.org/docs/networks/software-versions>,
<https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0023.md>
