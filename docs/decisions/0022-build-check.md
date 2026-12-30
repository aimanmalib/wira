# 0022. Checking a build before it is deployed

- Status: accepted
- Date: 2026-12-30

## Context

`wira check` asks the network, so a token team could only measure a contract after deploying it. The declared type of the
destination is already in the build.

## Decision

- **`wira check --wasm <file>` reads the spec in the file and nothing else.** It uses the code that reads the spec of a
  deployed contract, so a build and its deployment cannot get different answers from the same spec.
- **The answer is one of the two "spec only" verdicts.** The contract is not run. Running it would need a ledger with
  balances, and testnet gives that with the real host. The report says what it cannot know and names the next step.
- **Exit codes: 0 takes the address, 1 refuses it, 2 cannot be judged.** A build without a `transfer`, or with one that is
  not the transfer of a standard token, is wrong input. If it exited with 0, a release script pointed at the wrong file
  would pass.
- **Options about a deployed contract are refused** with `--wasm`, and so is `--fail-on`, because the exit code already
  gives that answer.
- **The tests use the builds in `fixtures/own-wasm`.** No contract code of another team is in this repository.

## Consequences

- A token that drops the id gets 0. The guide for token teams puts the testnet measurement right after this step.
- `docs/fix.md` holds the reports for both sample builds, and `check:numbers` fails when they differ from what the files
  give.
