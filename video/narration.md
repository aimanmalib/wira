# Narration

The words of the demo film, and what is on screen. `npm run check:numbers` compares its figures with the atlas.

| On screen | Words |
|---|---|
| Terminal: `./wira check` on SolvBTC, and the W address the check pays | On Stellar mainnet, this token can be paid to a plain address. Put a customer id in the address, and the same payment fails. |
| Three W addresses of the demo recipient with ids 1001, 1002 and 1003, and a line from the Stellar docs about the memo | Exchanges and vaults take deposits from many people at one address. The id says whose money it is. A contract call has no memo to fall back on. |
| The first screen of the live site, then its three groups of tokens one after the other | So I measured every custom token that moved in the last 100,000 ledgers. 5 of the 35 deliver the id. 16 refuse the payment: 15 confirmed by simulation, 1 by the contract spec alone. 13 take it and drop the id. |
| The atlas on the live site, by build, with the three busiest builds lit | Three contract builds carry 98.9% of those transfers, and all three refuse. |
| The page of SolvBTC: both results, the command that repeats them, and the badge. Then the address of the API | Each token has a page with its evidence, and one command that measures it again from your own machine. There is a badge for a README, and an API for wallets. |
| The lines that change in the sample token, and what `npm run compare:testnet` found for the token before and after | For token teams, the fix is one type and one event. Here is the same mock token on testnet, before and after. The first refuses. The second carries the id. |
| How a payment goes through the router, with the recorded testnet payment | Until a token changes, a small router on testnet gets it paid. The token goes straight to the receiver, and the router records the id. It never holds the funds. You can run it from the site, without a wallet. |
| Name, site and repository | No wallet needed. Enter a token and see for yourself. Wira. |
