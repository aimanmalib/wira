# 0018. A badge and a GitHub action for token teams

- Status: accepted
- Date: 2026-12-30

## Context

A token team can learn its result from the atlas, but nothing carried that result to the places a team already looks at:
the README of the token and its CI.

## Decision

- **The badge reads the atlas** and never starts a measurement. An image in a README is loaded by many people, and the
  public RPC endpoints should not pay for that. A contract outside the atlas gets "not measured", not an error, because
  the address is right and the answer is known. An address that is not a contract gets status 400.
- **The badge says "by spec"** when no simulation confirmed the result, and gives both results when W and M differ.
- **The action measures.** It is for the moment before an upgrade is released, so an old scan would not help. It runs the
  tool from the checkout GitHub makes of this repository, at the tag the workflow names. It does not call the site.
- **The verdicts that fail a job are an input.** By default these are the ones where a deposit would fail or arrive
  without its id. The same list is an option of the tool, `--fail-on`, so another CI can do the same.
- **No answer from an RPC endpoint does not fail a job.** The public endpoints are outside the control of the team. The
  action leaves a notice, and its outputs are empty, so a stricter workflow can test for that.

## Consequences

- Exit code 1 of `wira check` is new. It appears only with `--fail-on`.
- The action needs Node 22.12 or later on the runner. It does not install Node, because that would change the version for
  the later steps of the job.
- The report contains the name a token gives itself. The action pauses workflow commands while it prints the report.
- CI in this repository runs the action on SolvBTC and compares the result.
