# 0028. The first screen answers which address to pay

- Status: accepted
- Date: 2026-12-30

## Context

The first screen showed the census and one payment that fails. A visitor learned that there is a problem, and had to look
further for what to do. The question people bring is shorter: which address do I give to my customer?

## Decision

- **The page opens with an answer.** The first token of `picks` in `apps/web/site.config.json` is chosen, and its way, address and
  reason are there before anything is pressed. That token keeps the id, so its answer is complete on mainnet. Two more buttons
  choose a token for each of the other ways.
- **The answers come from `answerAddress`,** as for the command and the API. The example answers are made while the site is built. An
  answer for the visitor's own address comes from `/api/address`.
- **An example cannot be copied by a button.** It is labelled as an example. The copy button belongs to an address that was made for the
  visitor.
- **An old address goes away at once** when another token or customer is asked for, before the new answer is known.
- **A way whose contract is not on mainnet has no address.** The panel says so and leads to the testnet button.
- **Two figures, and the second is called a test in the same line.** Both rows have one sign for each token.
- **The testnet buttons share one queue and one set of limits.** Next.js can give each route its own copy of a module, so the
  service is kept on `globalThis`.
- **The census and the live check are the third section.** Their content did not change. A link with `?token=` scrolls to them.

## Consequences

- The recorded deposit run did not save the refusal of the W address, which is only simulated. The page shows the one that was
  saved with the router run, for the same token and recipient, with its own date.
- When the contracts are on mainnet, the panel shows the addresses without new code, because it follows the answer.
