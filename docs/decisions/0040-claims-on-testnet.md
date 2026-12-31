# 0040. Each claim about testnet is asked again

- Status: accepted
- Date: 2026-12-31
- Adds to: [0005](0005-testnet-demo.md)

## Context

`docs/onchain.md` names contracts and transactions. The unit tests compare it with answers saved in the repository, but a reader
had to open each link to see that the network says the same.

## Decision

- **`deployments/claims.json` lists every claim:** eight contracts with their code, and for each transaction its ledger, its sender
  and all its contract events. A test compares the list with `deployments/testnet.json`, the README and `docs/onchain.md`.
- **`npm run judge:claims` asks testnet,** two questions at a time, and prints one line for each claim. `npm run judge` runs it next to
  the mainnet step.
- **Horizon answers when Stellar RPC no longer can.** RPC keeps a transaction for about seven days. Horizon keeps it longer, but has no
  events. They come from the saved answer, and count only when the hash of its return value and events is the one in the result that
  Horizon reports. The line says which of the two answered.
- **No answer is not a pass.** When neither answers, or testnet was reset, the claim is "skipped", and so is the step of
  `npm run judge`. A transaction that the network does not know, or that differs in any part, is a failure.
- **One claim is about the caller:** an account that is neither the payer nor the recipient called `sweep`, without any authorization, and
  the money went to the recipient.
- **Tests that replace nothing share the modules they load,** so that `npm run judge` stays short with one more step. A test file that
  replaces a module, a clock or `fetch` still runs alone. `vitest.config.ts` reads the files to tell them apart.

## Consequences

- A new deployment or a new recorded run needs its entry in `deployments/claims.json`. The test fails until it is there.
- The second deposit address in `docs/onchain.md`, the one that the wallet paid, has no entry of its own as a contract. It had been
  opened before the recorded run, by a transaction that is not saved. Its two payments are in the list.
- When an unused contract is archived, the transaction that created it is asked for instead.
