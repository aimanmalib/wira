# 0015. A participant stands in for a probe that cannot be paid

- Status: accepted
- Date: 2026-12-30
- Adds to: [0003](0003-live-measurement.md). Its four simulations to the probe addresses still come first.

## Context

Some tokens keep an allow list and refuse the probe addresses even without an id. The control failed, so the verdict
rested on the spec alone. The events of a token show who takes part: each transfer names a payer and a recipient, and both
were allowed at that time.

## Decision

- **The probe first, then a participant.** When no payer can pay both probes, the check pays recent participants of the
  token instead: a contract for W, an account for M. It tries `holders.recipients` of each kind for each payer.
- **The pair stays a pair.** The participant is paid without an id and then with one, by the same payer at the same
  endpoint. The muxed result counts only when that plain payment worked. When it fails, the failed control to the probe
  stays in the record and the spec decides, as before.
- **The record says who was paid.** Each pair has `to`. The `reproduce` command names a participant with `--recipient`,
  and `wira verify` pays the same one again. The file is `schema` 3 and the answer of `/api/check` is `schema` 2.
- **A mint names one participant.** Its administrator need not hold the token.
- **The time limit of the search counts the queries only.** It counted the simulations between them too, so a busy
  endpoint could end the search early and change a verdict.
- **The site waits up to 30 seconds for a check, not 20.** A token with an allow list takes more simulations.

## Consequences

- The recipient differs from token to token. It is a public address from the token's own events, and nothing is sent to it.
- A Stellar Asset Contract can now be simulated to an account that holds the asset. The probe account has no trustline.
- A paused token, or one whose participants have no balance left, still gets a verdict from its spec.
