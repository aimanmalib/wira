# Narration

The words of the demo film, and what is on screen. `npm run check:numbers` compares its figures with the atlas.

| On screen | Words |
|---|---|
| Terminal: `./wira check` on SolvBTC, simulated on mainnet, and the W address in that payment | A customer sends a token to an exchange. The address holds the customer's id, so the exchange knows whose money it is. This token refuses it. |
| The 35 tokens by name. Each gets the sign of its result | I measured all 35 custom tokens that moved on Stellar mainnet in 100,000 ledgers. 5 keep the id. 13 drop it. 16 refuse the payment. |
| The rule in the source of the wallet, and the 12 tokens with that name | One wallet decides by the name of a parameter. 12 tokens have that name, and 10 of the 12 drop the id. |
| The live site: XAUM, an example address and customer 1001 are entered, and an M address is the answer | So I built Wira. Pick a token, enter your address and a customer number, and it tells you which address works. |
| The steps of a run started on the site: the plain address, then the payment to it on testnet | If the token cannot keep the id, the customer gets a plain address. Nothing exists there yet, and it can already be paid. |
| The next step of that run: the event with the customer number | One call moves the money to you, and the event names the customer. This is on testnet, with a mock token. |
| How a payment goes through the router, the names of the 7 tokens, and the recorded testnet payment | 7 of the 35 tokens refuse a new address, because they pay approved addresses only. For those, a router pays the approved address and names the customer. |
| The 35 tokens again: 5 with an M or W address alone, 33 in the test with a deposit address or the router as well | I also ran the contracts against the real code of all 35 tokens. In that test, 5 became 33. |
| Output of `./wira verify --sample 5`, then the address of the API | Every result comes with a command that repeats it, and wallets can ask the API. |
| Name, question, site and repository | It is not audited, and it is not on mainnet yet. Pick a token and see for yourself. |
