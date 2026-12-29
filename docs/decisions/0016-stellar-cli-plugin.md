# 0016. The Stellar CLI runs Wira as a plugin

- Status: accepted
- Date: 2026-12-30

## Context

People who write or deploy Stellar contracts already use the Stellar CLI. It runs `stellar <name>` as the program
`stellar-<name>` when that is on the `PATH`.

## Decision

- **One tool, two names.** `packages/cli` declares `wira` and `stellar-wira`. Both start `packages/cli/bin/wira.js`, so the
  commands, options and exit codes are the same.
- **The entry file is committed.** npm links it into `node_modules/.bin` and it is executable before the first build. The
  compiled `dist/main.js` does not exist at that moment. Without a build the entry file says how to make one.
- **From a clone only.** Nothing is published on npm. The user puts `node_modules/.bin` on the `PATH`.

## Consequences

- That folder also holds the commands of other packages, and the Stellar CLI lists those named `stellar-…` too.
- The unit tests start `stellar-wira` from the `PATH`, without the Stellar CLI. The CLI itself was tried by hand, with
  version 30.1.0: `stellar plugin ls`, `stellar wira check` and `stellar wira verify --offline`.
