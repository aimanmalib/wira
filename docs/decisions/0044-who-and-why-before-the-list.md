# 0044. Who needs it and what people ask come before the list

- Status: accepted
- Date: 2027-01-01
- Replaces in part: [0030](0030-short-phone-page.md)

## Context

"Who needs it" stood below the atlas, about 9,500 pixels down on a wide screen, because the 35 rows are above it. The questions that
readers asked first had their answers in `docs/` only: whether the sender of a payment tells who paid, and why a memo does not work.

## Decision

- **The order is the payment, the numbers, who needs it, the questions, and then the tools and the list.** It is the same on each screen.
- **"Who needs it" has the two projects that already leave custom tokens out,** in their own words, and the platform whose tokens refuse
  a customer number.
- **The six questions take each figure from the saved files.** `questions()` in `components/questions-section.tsx` reads them, so an
  answer cannot fall behind a new measurement. A phone folds the answers. A wide screen shows them.
- **The list starts with five rows on each screen** (`listStartsWith` in `apps/web/site.config.json`), in the order that is chosen. One
  button shows the others. A search or a filter always looks in all tokens. Without JavaScript every row is in the page.
- **The title says what a visitor gets,** and no longer asks a question. The sentence below it names one count, the tokens that name the
  customer today, because it is the reason for the rest. The signs of all tokens stay below the first screen of a phone.

## Consequences

- `apps/web/e2e/phone.spec.ts` checks the order, and that a wide screen folds the list only.
- The second payment of a testnet run has a title of its own, because two rows with one title looked like a mistake.
