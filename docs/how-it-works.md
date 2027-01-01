# How the addresses work

Which of them a token needs: [routes.md](routes.md). What none of them can do: [limits.md](limits.md). All contracts are on testnet only
and not audited; their ids are in [onchain.md](onchain.md). Each function, event and error, with commands to
try: [contracts.md](contracts.md).

## The deposit address

The factory has two functions. `address_of(to)` gives the plain address for an M or W address, and `sweep(token, to)` moves
what that address holds:

1. The address follows from the factory, the base address and the id. A server can compute it without a node.
2. The customer pays it with a normal transfer, from a wallet that sends to contract addresses. I [paid one from Varial](wallets.md).
3. Anyone may call `sweep`. The first call deploys a small contract there. The money can only go to the base address.
4. The factory emits a `credited` event with the id and the amount that arrived.

On testnet the first `sweep` cost 0.0050719 XLM in fees and the next one 0.0006994 XLM. There is no administrator and no upgrade
path. Code: [contracts/deposit-factory/src/lib.rs](../contracts/deposit-factory/src/lib.rs). Reasons and earlier work:
[decision 0026](decisions/0026-deposit-addresses.md).

## `wira watch`

It does the work of the recipient on testnet. It reads [a list of customers and tokens](../examples/customers.json), looks for payments to
their deposit addresses, through a twin or the router, and straight to an M or W address, calls `sweep` itself, and writes one JSON line
for each arrival: event, id, token, amount. Kill it at any moment and start it again: it goes on from where it stopped, and counts nothing
twice. `npm run demo:watch` shows that with six payments. Reasons and limits: [decision 0041](decisions/0041-watch.md).

```sh
WIRA_SWEEPER_SECRET=S... ./wira watch examples/customers.json --out ledger    # a testnet account that pays the fees
```

## The twin of a token

A twin is a second contract for one token. It holds nothing: its balances, symbol and decimals are those of the token.

1. Its address follows from the factory and the token, so anyone can compute it. Anyone can open it, once for each token.
2. The customer calls `transfer` of the twin, as for any token, with an M or W address as the recipient.
3. The twin calls the token's own `transfer`, from the customer straight to the base address.
4. It emits the standard `transfer` event with the id and the amount that arrived.

The recipient credits events only from a twin whose address its factory gives;
[packages/core/src/deposits.ts](../packages/core/src/deposits.ts) shows how. There is no administrator, no allowance and no
upgrade path. The send screen of the wallet I tried [does not pay a twin](wallets.md), so the call has to come from
an app that calls contracts. A [payment link](#a-payment-link-for-each-customer) makes it. Code: [contracts/twin/src/lib.rs](../contracts/twin/src/lib.rs). Reasons:
[decision 0031](decisions/0031-token-twin.md).

## The router

For software that calls contracts itself: one function, `pay(token, from, to, amount)`. It moves the token straight from the
payer to the base address, and its event names the id. It never holds money. Code:
[contracts/router/src/lib.rs](../contracts/router/src/lib.rs).

## A payment link for each customer

`/pay?token=…&to=…&id=…` on the site is a page for one customer. The answer panel gives the link. The page shows the whole
recipient, the number and the amount, then:

- the address to pay and its QR code, for a wallet that sends to such an address. This part needs no wallet in the browser;
- a button that asks Varial to sign the payment, also through a twin, on testnet. The page then reads the customer number from
  the event. [One such payment](https://stellar.expert/explorer/testnet/tx/611dcc6f927d34ecce4ed31e3c2d22c81c7b93cd6430726178221b03498e11e7).

Open [an example on testnet](https://wira.sasateguh.com/pay?token=CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL&to=GBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUMEJ&id=1042&amount=1.5):
a new account gets test tokens there. Reasons: [decision 0035](decisions/0035-payment-link.md).

## What runs where

| Where | What runs there | Sends a transaction |
|---|---|---|
| Stellar mainnet | Reads of contract specs and events, and simulated transfers: `wira check`, `wira scan`, `wira verify` and the form on the site | Never |
| Stellar testnet | [The deposit factory, the twin factory with one twin, the router, two sample tokens and the demo recipient](onchain.md), all deployed. `npm run demo:deposit`, `npm run demo:twin` and `npm run demo:testnet` pay through the first three. The two buttons on the site pay a deposit address and the router. `npm run compare:testnet` pays the changed token directly | Yes, with test keys and test funds |
| Your computer, no network | `./wira verify --offline` derives each verdict again from [atlas/evidence](../atlas/evidence), with the same code as a live check | No |
| [wira.sasateguh.com](https://wira.sasateguh.com) | The atlas as measured at the ledger shown, a live check when you ask, payment links, and the testnet buttons | On testnet only |
