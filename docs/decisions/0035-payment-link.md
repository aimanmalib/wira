# 0035. A payment link, and the page prepares the call of the twin

- Status: accepted
- Date: 2026-12-31
- Builds on: [0032](0032-twin-in-answers.md), [0034](0034-wallet-run.md)

## Context

The send screen of the wallet that was tried cannot pay a twin ([0034](0034-wallet-run.md)), so a token that pays approved addresses only had no
way for a person with a wallet. The wallet does sign a transaction that a page prepared. A recipient also had an address for a customer and
nothing to send to them.

## Decision

- **One link for each customer.** `/pay?token=…&to=…&id=…`, with an optional `amount`. The values are in the link and nothing is stored.
- **The answer comes from `answerAddress`,** the function behind `wira address` and `/api/address`. A link holds no contract to call and no
  address to pay, so a changed link cannot name a false twin or a false deposit address.
- **The address and its QR code come first.** They need no wallet in the browser. The button is the second way, and for a twin the page says
  that it is the only one that Varial can use.
- **The whole recipient, the number and the amount are shown before the button,** because the wallet shows a contract call and a link can
  name anybody.
- **The browser talks to the network itself.** It simulates, the wallet signs, and the page sends only the transaction that it prepared.
  After the signature no error reads as "nothing was sent".
- **Testnet only,** from a list in `apps/web/site.config.json`. A token that was measured on testnet is taken to be there, and
  `network` in the link overrides that.
- **The QR code is drawn here.** One size is enough for each address. It was compared with the output of another library, and no service sees who is
  paid.
- **`@stellar/varial-sdk` 7.0.0** talks to the wallet. It names `semver` 7.8.4, which has
  [an advisory](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) without a fixed release of the library, so `overrides` raises it to 7.8.6, as in
  [0021](0021-axios-override.md). The library is published as one built file.

## Consequences

- This is the only page that is made on request. In the WebKit of the tests it stopped before its load event after a few visits, and it did not
  when the font preloads were left out. The other pages keep them (`components/font-preload.tsx`).
- The wallet does not always answer when its window is closed, so the page has a "Stop waiting" button. What is signed after that is not sent.
- For an account that is seconds old the wallet can warn about a low balance. The page says so when it asks for test tokens.
- Other wallets are not wired. They can use the address.
