# 0023. A page for each token, and controls for the table

- Status: accepted
- Date: 2026-12-30

## Context

The table lists every token of the census. Finding one meant scrolling, and a result had no address to send to someone.

## Decision

- **Each token of the atlas has a page, `/token/<contract>`,** made while the site is built. Any other address is a 404,
  also for a real contract: the page shows a saved measurement, and the form on the home page measures the rest.
- **The page starts from the atlas and can measure again.** A new answer replaces both results on the page and is compared
  with the saved one in words. The title stays that of the atlas, and the page says so when the results differ.
- **The rows still come from the server.** The controls only choose and order them, so the whole table is there without
  JavaScript. The controls are off until their script runs.
- **All tokens are shown at first.** Hiding those below `discover.smallBelow` transfers is a choice of the reader. The
  census at the top never follows the controls.
- **A search covers code, name, project and contract.** The project is the label from the ecosystem database, as nothing
  on the network names the publisher of a contract.

## Consequences

- A new scan changes the set of pages. The page of a token that no longer moves is gone after the next deploy.
- On a phone each token is a card; from 768 px on it is a row.
