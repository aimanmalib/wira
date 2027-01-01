# 0047. A short page on a wide screen

- Status: accepted
- Date: 2027-01-01
- Adds to: [0030](0030-short-phone-page.md), which folds supporting detail on a phone only

## Context

At 1440 px the home page was more than 11,000 px tall. Three long parts explain what the demos above them already show: what a
wallet does today, how the router works, and the router run on testnet.

## Decision

- **A wide screen folds these three parts under their titles.** Each title is a button, and the order of the page stays the same.
- **The same component does it.** `folds` in `components/fold.tsx` says where a part is folded: on a phone, on a wide screen, or on
  both. A link to a part still opens it, and without JavaScript nothing is folded.
- **The router run has its own title.** It was inside the part on the router, so a visitor had to open that part to find the button.
- **The space between parts is 72 px on a wide screen,** down from 88.
- **A phone still shows the wallet part.** Its two pictures are short there, and the rules below them were folded already.

## Consequences

- An e2e test keeps the closed page at 9,000 px or less at 1440 px. Another opens each part with the keyboard.
- The limits stay open on a wide screen.
