# Demo film

[Watch it on YouTube](https://youtu.be/mdnie9Tz5HU): 81 seconds, 1920 × 1080, with sound. The file is not kept in Git: it is
attached to the [v1.1.0 release](https://github.com/aimanmalib/wira/releases/tag/v1.1.0).

- [narration.md](narration.md): the words, and what is on screen.
- [captions.srt](captions.srt): the captions with their times.

Where the pictures come from:

- The first scene is a drawing, and says so. No real address or memo is in it.
- The wallet is Varial 5.55.0, driven by the scripts behind `npm run demo:wallet` and `npm run demo:pay-page` on 31
  December 2026. Both runs are on testnet with WMOCK, a mock token written for the demo. Waiting is cut. The recording
  starts after the account is imported.
- These are the transactions of those runs: the
  [payment to the address of customer 1042](https://stellar.expert/explorer/testnet/tx/9a71a7a05143e62fbbbbfddd815bdeac9536ea7fe14ed2cba5949d1956871454),
  the [call that moves the money on](https://stellar.expert/explorer/testnet/tx/8d89af8d1e4ceee6e301b8dee6c15964de0a0a2db27a2d4d37d5322423ec9775)
  and the [payment from the pay page](https://stellar.expert/explorer/testnet/tx/78ca63f37ef5c32066b1d069c376955e3f62b8bfda877e5b9ea80943db9cc001).
  The send screen of the wallet does not pay the second contract, and [docs/wallets.md](../docs/wallets.md) says why.
- The two bars are [docs/demand.md](../docs/demand.md). None of the exchange addresses received one of the 35 tokens.
- The signs are the atlas at ledger 66255376, kept in [atlas/snapshots](../atlas/snapshots/66255376.json).
- The terminal shows the whole output of one run of `./wira try --all` on 1 January 2027, played faster
  than it ran. "33" is the result of that simulation, described in [docs/routes.md](../docs/routes.md): it runs the contracts
  on the code and balances of mainnet, assumes the signature of the payer, and sends nothing.
- The last scene is the first screen of the site on 1 January 2027.

An earlier film with the first, smaller atlas is attached to the
[v1.0.0 release](https://github.com/aimanmalib/wira/releases/tag/v1.0.0).
