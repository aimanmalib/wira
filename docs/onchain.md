# On-chain references

## Deployed by me during the hackathon (testnet)

Deployer: `GBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUMEJ`

| Contract | Address |
|---|---|
| Router | [`CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G`](https://stellar.expert/explorer/testnet/contract/CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G) |
| Sample token (mock, `WMOCK`) | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) |
| Sample token after the change (mock, `WMOCKM`) | [`CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX`](https://stellar.expert/explorer/testnet/contract/CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX) |
| Demo recipient | [`CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5`](https://stellar.expert/explorer/testnet/contract/CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5) |

The sample tokens are fixtures written for this demo. They have no value and anyone can mint them.

| Build in `fixtures/own-wasm` | SHA-256, also the code hash on testnet |
|---|---|
| `router.wasm` | `f60c378a68f500c92ffad2c4f81a7c50107821415d89704866aa2c397db23659` |
| `sample_legacy_token.wasm` | `e9960d73efd1002fccfaae4aa5429a0f2004875170cc063fd553bae4d90e69c3` |
| `sample_muxed_token.wasm` | `06a2a5b67cefd4f68d9d9c95a801f46b8acecb5601c0a7d76979d2fe68d13e0e` |
| `omnibus_demo.wasm` | `8a6821937b8386dda877169c2fc89c838a39c4ae7d8e25210373c61cab44627b` |

| Transaction | Hash |
|---|---|
| Router: upload code | [`b0b43b550d8f6564c5f0d9be5687e06c4401c42993fe1c20a2f427559027d385`](https://stellar.expert/explorer/testnet/tx/b0b43b550d8f6564c5f0d9be5687e06c4401c42993fe1c20a2f427559027d385) |
| Router: create contract | [`e08b927b6d72900eb3b6d552a761b7ffb60952cb722faf8d6832e332e0e9435a`](https://stellar.expert/explorer/testnet/tx/e08b927b6d72900eb3b6d552a761b7ffb60952cb722faf8d6832e332e0e9435a) |
| Sample token: upload code | [`f4a51fbcf06c3ad31a63f9e323796e1b441fd07a51fedc4057047e65b5a454d1`](https://stellar.expert/explorer/testnet/tx/f4a51fbcf06c3ad31a63f9e323796e1b441fd07a51fedc4057047e65b5a454d1) |
| Sample token: create contract | [`67ff9f58b60f1934d095496986a5eef435f6d88c0bded0c9739a3b8921c1fca8`](https://stellar.expert/explorer/testnet/tx/67ff9f58b60f1934d095496986a5eef435f6d88c0bded0c9739a3b8921c1fca8) |
| Sample token after the change: upload code | [`2485c55032ab3384204f574fc3d0f5e99f88bb824736e9297c70e514856cd693`](https://stellar.expert/explorer/testnet/tx/2485c55032ab3384204f574fc3d0f5e99f88bb824736e9297c70e514856cd693) |
| Sample token after the change: create contract | [`a804fbc78aa6839a8bf4fd821eb346a39b4b366be9190e71bb4a723cf691cf07`](https://stellar.expert/explorer/testnet/tx/a804fbc78aa6839a8bf4fd821eb346a39b4b366be9190e71bb4a723cf691cf07) |
| Demo recipient: upload code | [`2248ed0a701ca526bcc2e8e9c96a51ccea0a5186ca5eaf5b82bc5210171d2fa1`](https://stellar.expert/explorer/testnet/tx/2248ed0a701ca526bcc2e8e9c96a51ccea0a5186ca5eaf5b82bc5210171d2fa1) |
| Demo recipient: create contract | [`61e5ee55c771d05ee55c0724127a63f2576a9cacbd1abc6d3455430ef5646b7d`](https://stellar.expert/explorer/testnet/tx/61e5ee55c771d05ee55c0724127a63f2576a9cacbd1abc6d3455430ef5646b7d) |

### The recorded demo run

One payer sends two tokens to one W address, the demo recipient plus the id `12999349670986092161`:
`WDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZNDG66TPUN4OQG6ZO`.
The payer is `GCN5RBFBFXNPKFNJ75MW55XY47SFO7SFMOWMZA3PX4AWBZPCEIVPBX6Y`.

| Step | Result |
|---|---|
| Mint 25 WMOCK | [`e58029341b1577bcde92de3178113bc0cb302630948aa32bc5963ae600079590`](https://stellar.expert/explorer/testnet/tx/e58029341b1577bcde92de3178113bc0cb302630948aa32bc5963ae600079590) |
| WMOCK `transfer` to the W address | refused in simulation at ledger 6492709: `Error(WasmVm, InvalidAction)`. To the plain C address the same call is accepted. No transaction was sent. |
| The same 25 WMOCK through `router.pay` | [`efa8d7bd5829e6ab0bf5fa8315206f7b4ee0058dbda5ac8e607d6bdb53406a23`](https://stellar.expert/explorer/testnet/tx/efa8d7bd5829e6ab0bf5fa8315206f7b4ee0058dbda5ac8e607d6bdb53406a23) |
| 2 XLM `transfer` straight to the W address | [`92a5370595c710623b420e500248bee45337bbfc9621ecaf5c3921db4b3147bd`](https://stellar.expert/explorer/testnet/tx/92a5370595c710623b420e500248bee45337bbfc9621ecaf5c3921db4b3147bd) |

The router payment carries the id in a `routed` event, the XLM payment in `to_muxed_id` of its `transfer` event.
[`examples/receiver-indexer.ts`](../examples/receiver-indexer.ts) reads both and credits them to the same id.

### The token after the change

The second sample token takes a `MuxedAddress`. The payer `GD2OAJ3ZOGBYGRGQT4CRVTPC5RXG53A5S2KHLX3TJUCU3LDDPUA4EWTY`
sent 25 WMOCKM straight to the W address
`WDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZWDC22U4KJJSFZCBK`, without the router:
[`073455863f0a0bd706452647b8436e8200ca5ac8c3e714b687ea60283ed46588`](https://stellar.expert/explorer/testnet/tx/073455863f0a0bd706452647b8436e8200ca5ac8c3e714b687ea60283ed46588).
Its `transfer` event names the id `15592260884555444782`.

The measurements of both tokens are in [`fixtures/testnet`](../fixtures/testnet), and the
[README](../README.md#before-and-after-the-change) puts them side by side.

### Check it yourself

`npm run demo:testnet` repeats the run with a new payer key and a new id, funded by friendbot. The key stays in memory:
it is neither printed nor saved.
`npm run compare:testnet` does the same for the two sample tokens.

[`deployments/testnet-evidence`](../deployments/testnet-evidence) keeps the full `getTransaction` answer for every hash
above, because an RPC endpoint forgets a transaction after about a week and testnet is reset from time to time. The unit
tests recompute each hash from the recorded envelope. After a reset, `npm run deploy:testnet` deploys the contracts again.

## Observed on mainnet: third-party contracts, read-only simulation, no transaction sent

I did not deploy these contracts and have no relation to their teams. Each row is a recorded measurement in `fixtures/`,
which `./wira verify --offline` derives again.

| Token | Contract | W | M | Ledger |
|---|---|---|---|---|
| CPAL | `CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE` | drops_id | drops_id | 66234982 |
| deJTRSY | `CBI7UCH5KGSVQRO5H4SUCZUTZABCITZLRHQQZTWL2TK4RZ72TAR6IHRV` | rejects | rejects | 66234983 |
| QSTAY | `CCX2EEVMWOWHY65NOZBZACBIVR2ICNE2G4F56Z5Q2RHAADS5QW7ZPO3C` | not_sep41 | not_sep41 | 66234987 |
| SOL | `CDJXSUXNKP6YPEPRQUSMPP2IMPYOH5GLU7ZUZV5OZCMA3AMW7BT4TXAD` | accepts_static | accepts_static | 66234984 |
| SolvBTC | `CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN` | rejects | rejects | 66234979 |
| XAUM | `CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO` | tags_id | tags_id | 66234981 |
| native | `CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA` | tags_id | tags_id | 66234986 |

What each verdict means: [decisions/0002-evidence-and-verdicts.md](decisions/0002-evidence-and-verdicts.md).
