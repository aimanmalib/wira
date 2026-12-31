# 0030. A phone gets the short page

- Status: accepted; the order of the page is replaced by [0044](0044-who-and-why-before-the-list.md)
- Date: 2026-12-31

## Context

On an iPhone 13 the home page was about 24,000 CSS pixels high. More than half of it was one card for each token. The answers, the
testnet buttons and the note about wallets were hard to find between them.

## Decision

- **On a phone, supporting detail is folded under its title.** `components/fold.tsx` does this. From 768 px on nothing is
  folded, and the button is not there.
- **Nothing is only reachable by chance.** A title says what is under it. A link to a folded part opens it, also when the page is
  opened with that link. Without JavaScript nothing is folded.
- **The list starts with the tokens that have a public label and the five busiest** (`busiestOnPhone` in
  `apps/web/site.config.json`). One button shows the others. A search or a filter always looks in all tokens and shows each match.
- **The answers come first:** the address panel, the deposit run on testnet, the note about wallets, then the census, the film and
  the atlas. The order is the same on a wide screen.
- **The first screen of a phone has one idea:** choose a token, get an address. The counts follow right below the panel.
- **The limits stay open.** What works, what is on testnet only and what is missing is not folded away.

## Consequences

- The e2e tests open a folded part before they use it (`unfold` in `apps/web/e2e/helpers.ts`), and the tests for contrast and for
  overflow open everything first.
- `apps/web/e2e/phone.spec.ts` fails when the closed page reaches 8,000 pixels, when a token cannot be found, or when a link inside
  the page leads to something folded.
