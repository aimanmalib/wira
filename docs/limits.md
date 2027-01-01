# Limits

What Wira does not do, and what its results do not say.

## The atlas

- **It covers the custom tokens that moved, not the ones that exist.** A token without a transfer in the last 100,000
  ledgers before the scan is missing. The next scan can find other tokens.
- **Most of the tokens are small.** The table shows the number of transfers for each. That number says nothing about value
  held or number of holders. A count of tokens gives a test token the same weight as a large one.
- **Contracts whose `transfer` is not the one of a fungible token are passed over.** They are listed in
  [findings.md](findings.md) with what they declare.
- **It is a snapshot.** Each row was measured at the ledger shown. A token team can upgrade its contract at any time.
  Nothing refreshes the atlas by itself.
- **A "spec only" verdict is weaker.** It rests on the declared parameter type, because even the plain transfer failed, to the
  probe address and to addresses that moved the token before. That can mean a paused token, an allow list that changed, or
  holders without a spendable balance.
- **A simulation is not a payment.** It runs the contract against the current ledger state on one RPC endpoint. Wira
  trusts what that endpoint says.
- **One payer and one recipient stand for the token.** A contract could treat other payers, amounts or destinations
  differently. For a token with an allow list, the recipient is an address that took part before.
- **"Accepts but drops the id" is about the event of the token.** A token could record the id somewhere Wira does not look.
- **A build is a code hash, not a publisher.** Two tokens with the same hash run the same code. They can have different
  administrators, settings and owners, and each contract is upgraded on its own.
- **It does not show that anyone lost money.** Of the 36,650 transfers of these 35 tokens from ledger 66155353 up to
  ledger 66255353, none carried an id. A token that drops the id does not show it in the event, so for those the 150
  signed transactions were read too. `npm run demand:custom` repeats this. The atlas says where an id would arrive if
  someone used one.
- **A verdict is about compatibility only.** It is not a review of a token's safety or quality.

## The check

- It depends on public RPC endpoints, which limit requests and are sometimes slow or unavailable.
- Payers are found in events the endpoints still keep, about seven days. A token without a recent transfer or mint gets a
  verdict from its spec.
- The site keeps an answer for ten minutes and limits how many checks a visitor can start.
- `wira check --wasm` reads the declared type and the name of the destination in a build and does not run the contract. It cannot
  tell a token that names the id from one that drops it.

## The wallet

- **One screen of one wallet was tried.** The send screen of Varial 5.55.0 paid a deposit address on testnet, and the second sample
  token to an M address. It could not pay a twin ([wallets.md](wallets.md#the-run)). Those were new accounts with mock tokens. Nothing was tried on mainnet.
- **Two rules were read in the source** and compared with the atlas. A later release may have other rules.

## The router

- **Testnet only, and not audited.** Do not use it with real funds.
- **The recipient has to take part.** An exchange that does not read `routed` events from this router will see the tokens
  arrive without an id.
- **An event is worth as much as the token in it.** A dishonest token can report any balance. A recipient has to list the
  tokens and the router it accepts, as `packages/core/src/deposits.ts` does.
- **It cannot be changed.** A fix means a new contract with a new address.
- The sample token after the change is a mock too, and not audited. It has no allowances and no burn, so it shows the
  change and is not a token to copy.
- The demo pays a mock token. No third-party token was paid through the router.
- **The two buttons on the site run set payments on testnet.** One pays a deposit address for a customer number that you choose, the other
  pays through the router. The server signs with test keys that it makes for the run and does not save. You cannot choose the token, the
  amount or the recipient. The recipient of a deposit run is a new address that nobody holds.
- The buttons share an hourly limit for each visitor and for the site, and two runs at a time. When friendbot or testnet does
  not answer, the page shows an earlier run, with its own number, labelled "Recorded run" with its date.
- Testnet is reset from time to time. After that the links stop working, and `deployments/testnet-evidence/` keeps the
  recorded answers. `npm run judge:claims` then says "skipped" for each claim, and does not count it as passed.

## The deposit addresses

- **Testnet only, and not audited.** Do not use them with real funds. An address works only on the network of its factory, and a
  C address does not say which network that is. Money sent to a testnet deposit address on mainnet could not be moved.
- **They were tested on the mainnet tokens, not used there.** [routes.md](routes.md) is a test in a local host with the payer's signature
  assumed. Nothing was sent. It pays from the holder that the atlas names, or from a recent one if that address is empty now. A new
  run reads mainnet as it is then, so its counts can differ.
- **`wira try` is a simulation as well.** One public node runs it on the state of mainnet at that ledger. Two contracts of other teams carry
  it, a multicall and the Stellar Registry. The node notes that the payer has to sign and checks no signature.
- **`wira try --all` skips a token when it finds nobody who holds it.** On 1 January 2027 that was `xvXLMUSDC`: the output says
  "not tried", and the token counts as one that does not name the customer. In the saved test no payment of it worked either.
- **Not for each token.** The token has to let a contract send its own balance. A token that calls another contract in the
  name of the sender, or pays approved holders only, can refuse. Money sent in such a token could stay at the address.
- **`wira address` and `/api/address` do not look at the recipient.** The test paid one contract address. A token with approved holders can
  still refuse yours, and nothing checks that the address exists or that you can spend from it. The answer rests on the ledger of the
  test, so send a small amount first.
- **One `sweep` moves one token.** Somebody has to call it and pay the network fee. In the recorded testnet run that was 0.0050719 XLM
  for the first `sweep` of an address and 0.0006994 XLM for the next one ([onchain.md](onchain.md#the-deposit-address)). With a real
  token or on mainnet it can differ.
- **An address that nobody touches for 120 days is archived by the network.** `sweep` restores it in the same call
  ([CAP-66](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0066.md)), which costs more. A test covers a pause of a
  year.
- **A recipient has to know the factory.** Anyone can deploy a contract that publishes `credited` events. Trust those from the
  factory id you know, for the tokens you accept.

## `wira watch`

- **Testnet only.** The key in `WIRA_SWEEPER_SECRET` pays the network fees. It never holds the money of a customer.
- **It costs a fee for each payment to a deposit address,** also for a very small one. One `sweep` has a limit, `watch.maxFee` in
  `wira.config.json`. There is no limit for a day.
- **It has to run again before the endpoint forgets.** Public endpoints keep events for about seven days. After a longer pause it
  refuses to start, because payments could be missing.
- **A line is one arrival, not always one payment.** Two payments that wait at the same deposit address arrive together, as one line.
- **A payment straight to the plain base address has no id,** so it is not in the ledger. One with an id that is not in the list is, with
  `"listed": false`.
- **It believes the network at once.** Stellar does not take back a closed ledger, but the answer comes from an RPC endpoint that you chose
  to trust.

## The twin of a token

- **Testnet only, and not audited.** Do not use it with real funds. One twin is open there, for the sample token
  ([onchain.md](onchain.md#the-twin-of-the-sample-token)). For the mainnet tokens it was tested in a local host on their code and
  balances ([routes.md](routes.md)), with the payer's signature assumed.
- **The send screen of Varial 5.55.0 cannot pay it.** The server of the wallet does not prepare a transfer that also signs for a second
  contract, and a twin has to call the token ([wallets.md](wallets.md#the-run)). An app that calls contracts has to make the call. Other
  wallets were not tried.
- **It refuses an amount of 0.** An app that simulates a payment of 0 to learn the fee gets an error.
- **A memo alone does not reach it.** The id has to be in the address. A G address with a memo works only in an app that turns the
  two into an M address before it calls the contract.
- **It is not a copy of the token and not a complete token.** It has no `approve`, `transfer_from` or `burn`, so an application that
  needs an allowance has to use the token itself.
- **It cannot pay where the token cannot.** A paused token, or a recipient that the token does not approve, stops the twin too.
- **It refuses a payment to yourself.** The balance does not grow, so it reads as a payment that did not arrive.
- **A wallet that lists the token and its twin shows the same balance twice.** There is one balance. The name of the twin ends in
  ", with customer id".
- **A recipient has to know the factory.** Credit only the events of the twin whose address that factory gives for a token you accept.
- **A payer has to know it too.** Add a twin only at an address that Wira gave or that `twin_of` of the factory gives. Another contract can look the
  same and ask for a signature that moves the token somewhere else.
- **It cannot be changed.** A fix means a new factory, with new addresses.

## The payment link

- **Its button pays on testnet only.** For a mainnet token that keeps the id, the page gives the address to pay. For the others it says that
  the contract is not on mainnet yet, and gives no address.
- **A link can name anybody.** The site checks that the values are valid, not whose they are. A payer has to compare the whole
  recipient with the one they know. The page shows it before the button.
- **One wallet is wired:** Varial in a desktop browser. It was tried once from a new account, with version 5.55.0 and the sample token
  ([wallets.md](wallets.md#from-a-payment-link)). On a phone the address and its QR code are there, and the button is not.
- **The wallet does not show the customer number in its first window.** It shows a contract call. The page refuses to send a transaction
  that differs from the one it prepared.
- **Only the twin that the factory gives.** The page computes its address from the token and the factory. It takes no contract to
  call from the link, because a contract that looks like a twin could ask for a signature that moves the token somewhere else.
- **The site keeps no record.** The page talks to the testnet endpoint from the browser. The values of the link are in its address, so
  they reach the server of the site and its logs as any address of a page does.

## The supply of a token

- **It is what the contract answered,** at a later ledger than the atlas. Nobody compared it with reserves.
- **It is not a value.** The tokens are in different currencies, so the numbers cannot be added up or compared with each other.
- **"No public label" says nothing about a token.** The directory has no entry for that contract. Some tokens name their issuer
  themselves and still have none.

## The count of payments into exchanges

- **It is about XLM and issued assets.** In 100,000 ledgers none of the exchange addresses I read received one of the
  35 tokens. The count shows how exchanges tell customers apart, and not that one takes a custom token.
- **The addresses ask for a memo,** so a high share is expected. How it was counted: [demand.md](demand.md).

## The count of payers that share an address

- **A customer id is a muxed id.** The payments into the account with the most payers were found in the events of the tokens.
  Those tokens refuse an M or a W address, so none of the payments could carry one.
- **A token can have a text of its own.** I opened 24 payments into that account. Each calls `safe_transfer`, a function of
  these tokens that takes a text, and each text is different. In the
  [public source of the Spiko tokens](https://github.com/spiko-tech/stellar-contracts/blob/60b7110d042bdb7ab888013f72ace76db3ca0309/contracts/token/src/contract.rs#L304-L334)
  it is a key that prevents duplicate calls. The event does not show it. I do not know whether the owner of the account also
  uses it to match payments.
- **Different payers are different addresses.** One person can have several.
- **The owner is read from a label.** StellarExpert labels the account that opened the account with the most payers Spiko.
  I looked at 40 of its 1,146 payers, picked with a fixed seed, and the same account opened each of them. I did not look at
  the others.

## Not done

- Paying from your own wallet on mainnet. The [payment link](#the-payment-link) signs on testnet only.
- Automatic refresh of the atlas.
- Packages on npm or crates.io. Use a clone.
- Use by an exchange, a wallet or a token team.
