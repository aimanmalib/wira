# Narration

The words of the demo film, and what is on screen. `npm run check:numbers` compares its figures with the atlas.

| On screen | Words |
|---|---|
| Terminal: `./wira check` on SolvBTC, and the W address the check pays | On Stellar mainnet, this token can be paid to a plain address. Put a customer id in the address, and the same payment fails. |
| Three W addresses of the demo recipient with ids 1001, 1002 and 1003, and a line from the Protocol 30 guide | Exchanges and wallets take deposits from many people at one address. The id says whose money it is. Whether that works is up to each token, and I could not find a list. |
| The live site: a check of SolvBTC, before, during and after | So I built Wira. It reads the contract spec, then simulates the same transfer with and without the id. No wallet, no key, no fee. |
| The atlas on the live site | 7 of the 10 most active custom tokens could not be paid to a muxed address: 3 confirmed by simulation, 4 by the contract spec alone. |
| The two rows that accept a payment and drop the id | Two more accept the payment, but leave the id out of the event. |
| The open row of SolvBTC, then the result lines of `npm run judge` | Each row opens to its evidence. One command measures tokens again from your own machine. |
| How a payment goes through the router, with the recorded testnet payment | For a token that refuses, there is a small router contract, live on testnet. You pay through it, the token goes straight to the receiver, and the router records the id. The router never holds the funds. |
| Name, site and repository | Enter a token and see for yourself. Wira. |
