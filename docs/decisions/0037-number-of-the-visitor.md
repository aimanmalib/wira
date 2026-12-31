# 0037. The first screen pays with the number of the visitor

- Status: accepted
- Date: 2026-12-31
- Replaces: in [0028](0028-answer-first.md), the panel as the first screen; in [0013](0013-router-button.md), "answers 400 to a body
  or a query" for the deposit demo, and one run at a time

## Context

The first screen was a form with a list of tokens. A reader had to know what a muxed address is before the answer meant
anything, and the button that shows it working was a section further down.

## Decision

- **The page opens with a question and two entries of a book:** a payment without a name, and one with a number. The second number is
  the one in the field below it.
- **The button pays with that number.** `POST /api/demo/deposit?id=1042` takes a whole number from 0 to 2^64 - 1 and nothing else. The
  number in the book is then read from the event of the transaction, and the entry links to it.
- **Each run has a receiver of its own.** A deposit address belongs to one receiver and one number. With one receiver for all, the
  second person who types 1042 would find the address used, and somebody who leaves in the middle would leave money at it.
- **Two runs at a time, and more for each visitor.** The limits are in `wira.config.json` under `routerDemo`.
- **Exchanges and custom tokens stand next to each other below it,** as two bars from `atlas/exchanges.json` and
  `atlas/custom-tags.json`. They replace the count of XLM and USDC on the site.
- **The panel that answers for one token is the next step,** with the same content.

## Consequences

- The receiver of a run is an address without a contract. The mock token keeps a balance for it, and nobody can move that balance.
- When testnet does not answer, the page shows the recorded run with the number of that run, and says so.
