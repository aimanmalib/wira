# Demo film

[Watch it on YouTube](https://youtu.be/vS6GdV209A0): 78 seconds, 1920 × 1080, with sound. The file is not kept in Git.

- [narration.md](narration.md): the words, and what is on screen.
- [captions.srt](captions.srt): the captions with their times.

Where the pictures come from:

- The site is photographed at https://wira.sasateguh.com. The address typed into it is an example, not to be paid.
- The terminal lines are output of the commands they show.
- The deposit is one press of the button on the site, on 30 December 2026. These are real transactions on testnet: the
  [payment to the plain address](https://stellar.expert/explorer/testnet/tx/7f8fb0f2eaf217950e2b22375956910ad52b65c0cfab946f99246d301b5e96b8)
  and the [call that moves the money on](https://stellar.expert/explorer/testnet/tx/2f71904db493a4afacbc358c7f4a94f54f5fb90ccf6ef83f25a9874f9e4b0165).
- The payment through the router is `demo.router_pay_tx` in [deployments/testnet.json](../deployments/testnet.json). WMOCK
  is a mock token written for the demo.
- The line of code of the wallet is quoted from its source, as linked in [docs/wallets.md](../docs/wallets.md).
- Figures are those of the atlas at ledger 66255376, kept in [atlas/snapshots](../atlas/snapshots/66255376.json). "5 became
  33" is the test in [docs/routes.md](../docs/routes.md): it runs on the code and balances of mainnet, assumes the signature
  of the payer, and sends nothing.

An earlier film with the first, smaller atlas is attached to the
[v1.0.0 release](https://github.com/aimanmalib/wira/releases/tag/v1.0.0).
