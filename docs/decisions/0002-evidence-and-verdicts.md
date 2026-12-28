# 0002. Evidence and verdicts

- Status: accepted
- Date: 2026-12-28

## Context

A token gets one verdict for W destinations and one for M. Two kinds of evidence exist: the published contract
spec, and a pair of simulated transfers that differ only in the destination (plain address, then the same address
with an id).

## Decision

`packages/core/src/classify.ts` is a pure function of that evidence. The first matching row decides.

| Spec | Control transfer | Muxed transfer | Verdict |
|---|---|---|---|
| `transfer` is not (address, address or muxed_address, i128) | any | any | `not_sep41` |
| `address` | any | passes | `unknown`, conflict |
| any | passes | passes, event has the id sent | `tags_id` |
| any | passes | passes, event has another id | `unknown`, conflict |
| any | passes | passes, event has no id | `drops_id` |
| any | passes | fails | `rejects` |
| Stellar Asset Contract | fails or not run | any | `tags_id`, basis `sac` |
| `address` | fails or not run | fails or not run | `rejects_static` |
| `muxed_address` | fails or not run | any | `accepts_static` |

- A muxed result without a working control is not counted as acceptance: the control shows the holder can pay at all.
- When a control was run and failed, its error is kept as a note. It can mean an allow list or a balance.
- Only a `u64` counts as the id. `to_muxed_id` can also carry a text or bytes memo, which is not what was sent.
- Only events of the token itself, from calls that were not rolled back, are read. The last `transfer` wins.
- SDK objects are converted to XDR-JSON first (`json.ts`), so recorded and live results go through one parser.

## Consequences

- Recorded results can be replayed without a network and without storing any contract code.
- An SDK release that changes XDR-JSON names breaks the tests in `packages/core/test/simulate.test.ts`.
