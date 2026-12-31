# On-chain references

## Deployed by me during the hackathon (testnet)

Deployer: `GBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUMEJ`

| Contract | Address |
|---|---|
| Router | [`CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G`](https://stellar.expert/explorer/testnet/contract/CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G) |
| Sample token (mock, `WMOCK`) | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) |
| Sample token after the change (mock, `WMOCKM`) | [`CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX`](https://stellar.expert/explorer/testnet/contract/CDFZGAMSF24RLWU2NMRDH53LKLIBQCXWCITVKSH4ZJV5TX3UMT6W3LJX) |
| Deposit factory | [`CBXUO7TOTOESRBN6UKHAXXDDTFPDMFUI2CKX2EMP7F7H5ZJHQMWBKFOL`](https://stellar.expert/explorer/testnet/contract/CBXUO7TOTOESRBN6UKHAXXDDTFPDMFUI2CKX2EMP7F7H5ZJHQMWBKFOL) |
| Twin factory | [`CBMBKTEL4G4CDGBWEZ7HK2TPGTZAQSMDBZKIOJKG3S2DSW6JG77SYOMT`](https://stellar.expert/explorer/testnet/contract/CBMBKTEL4G4CDGBWEZ7HK2TPGTZAQSMDBZKIOJKG3S2DSW6JG77SYOMT) |
| Twin of the sample token | [`CBJSWLIZ2O26MWZ3CWIAKVS4RPKXTPZHYXIXBEDPABF2LB5C3X64TSDH`](https://stellar.expert/explorer/testnet/contract/CBJSWLIZ2O26MWZ3CWIAKVS4RPKXTPZHYXIXBEDPABF2LB5C3X64TSDH) |
| Demo recipient | [`CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5`](https://stellar.expert/explorer/testnet/contract/CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5) |

The sample tokens are fixtures written for this demo. They have no value and anyone can mint them.

| Build in `fixtures/own-wasm` | SHA-256, also the code hash on testnet |
|---|---|
| `router.wasm` | `f60c378a68f500c92ffad2c4f81a7c50107821415d89704866aa2c397db23659` |
| `sample_legacy_token.wasm` | `e9960d73efd1002fccfaae4aa5429a0f2004875170cc063fd553bae4d90e69c3` |
| `sample_muxed_token.wasm` | `06a2a5b67cefd4f68d9d9c95a801f46b8acecb5601c0a7d76979d2fe68d13e0e` |
| `deposit_factory.wasm` | `2c9102675a265ec0fdeec3a3a702e62ee4a5d7ed4227612f0f74d779b3d60efa` |
| `deposit.wasm`, which the factory deploys at each deposit address | `698336153acbc9499e2f362b5eaa73ed53f6d65cb593671ca4bef07de0011bd8` |
| `twin_factory.wasm` | `060044d8dcdf62ea90bfc45129b9756bcfa68a0e2f8aeaa2e297f2e72105cc84` |
| `twin.wasm`, which the factory deploys once for each token | `9a323dc29aa0e57941987841c1c39ef120db041aacab417207ae51462cbfe974` |
| `omnibus_demo.wasm` | `8a6821937b8386dda877169c2fc89c838a39c4ae7d8e25210373c61cab44627b` |

| Transaction | Hash |
|---|---|
| Router: upload code | [`b0b43b550d8f6564c5f0d9be5687e06c4401c42993fe1c20a2f427559027d385`](https://stellar.expert/explorer/testnet/tx/b0b43b550d8f6564c5f0d9be5687e06c4401c42993fe1c20a2f427559027d385) |
| Router: create contract | [`e08b927b6d72900eb3b6d552a761b7ffb60952cb722faf8d6832e332e0e9435a`](https://stellar.expert/explorer/testnet/tx/e08b927b6d72900eb3b6d552a761b7ffb60952cb722faf8d6832e332e0e9435a) |
| Sample token: upload code | [`f4a51fbcf06c3ad31a63f9e323796e1b441fd07a51fedc4057047e65b5a454d1`](https://stellar.expert/explorer/testnet/tx/f4a51fbcf06c3ad31a63f9e323796e1b441fd07a51fedc4057047e65b5a454d1) |
| Sample token: create contract | [`67ff9f58b60f1934d095496986a5eef435f6d88c0bded0c9739a3b8921c1fca8`](https://stellar.expert/explorer/testnet/tx/67ff9f58b60f1934d095496986a5eef435f6d88c0bded0c9739a3b8921c1fca8) |
| Sample token after the change: upload code | [`2485c55032ab3384204f574fc3d0f5e99f88bb824736e9297c70e514856cd693`](https://stellar.expert/explorer/testnet/tx/2485c55032ab3384204f574fc3d0f5e99f88bb824736e9297c70e514856cd693) |
| Sample token after the change: create contract | [`a804fbc78aa6839a8bf4fd821eb346a39b4b366be9190e71bb4a723cf691cf07`](https://stellar.expert/explorer/testnet/tx/a804fbc78aa6839a8bf4fd821eb346a39b4b366be9190e71bb4a723cf691cf07) |
| Deposit address: upload code | [`6fe0529ea83dd5390c3a0890111dbdaf429bd37698752908e7a5c9cb72d65e2f`](https://stellar.expert/explorer/testnet/tx/6fe0529ea83dd5390c3a0890111dbdaf429bd37698752908e7a5c9cb72d65e2f) |
| Deposit factory: upload code | [`fe3f108ec85ca832e361aecbf5cd4f1e0ccc4d721d4bbafcf36e571fcc55868a`](https://stellar.expert/explorer/testnet/tx/fe3f108ec85ca832e361aecbf5cd4f1e0ccc4d721d4bbafcf36e571fcc55868a) |
| Deposit factory: create contract | [`a44bc147719f2dd97edcbf513b56571dea0a4fdb873df7d96913677585f0ec84`](https://stellar.expert/explorer/testnet/tx/a44bc147719f2dd97edcbf513b56571dea0a4fdb873df7d96913677585f0ec84) |
| Twin: upload code | [`7334b12f62a22175753a547077e7f64b227b76d35d8caa04e988b3a11451e603`](https://stellar.expert/explorer/testnet/tx/7334b12f62a22175753a547077e7f64b227b76d35d8caa04e988b3a11451e603) |
| Twin factory: upload code | [`2f5f6b099f10d84d9ce95b987b773bedb400a5973a863faadbee508fe3c67f4f`](https://stellar.expert/explorer/testnet/tx/2f5f6b099f10d84d9ce95b987b773bedb400a5973a863faadbee508fe3c67f4f) |
| Twin factory: create contract | [`c6b3685de53193a0db85050933798706386a235a55b79942c84522fa198d90a3`](https://stellar.expert/explorer/testnet/tx/c6b3685de53193a0db85050933798706386a235a55b79942c84522fa198d90a3) |
| Twin of the sample token: `open` of the factory | [`939b308a0d0574318f9986bd06b3bbdbdad329a615b9dcaa3364fd9bd7f0e995`](https://stellar.expert/explorer/testnet/tx/939b308a0d0574318f9986bd06b3bbdbdad329a615b9dcaa3364fd9bd7f0e995) |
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

The second sample token takes a `MuxedAddress`. The payer `GA437VRTKXXNFOGORD2R6XIYOCZ3AW5QW3OHCHWL2EABHXV246GHZKC2`
sent 25 WMOCKM straight to the W address
`WDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSYVIOP4BQU3T6U3TUQ`, without the router:
[`9b1813a87993ad93ef040d5e7212f914973185748895edabdcda2f663e86ea20`](https://stellar.expert/explorer/testnet/tx/9b1813a87993ad93ef040d5e7212f914973185748895edabdcda2f663e86ea20).
Its `transfer` event names the id `6128975793934466726`.

The measurements of both tokens are in [`fixtures/testnet`](../fixtures/testnet), and the
[README](../README.md#before-and-after-the-change) puts them side by side.

### The deposit address

A customer pays the demo recipient under the id `17975793608560197000`, in the token that refuses the W address
`WDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6LW3EGBD555RD7KI`.
The deposit address of that id is [`CDNLY75A6N4ONOHGYRR4Q44DBWWMPHCAHJ3JJWIN7WUSFZ4CISDAYVMF`](https://stellar.expert/explorer/testnet/contract/CDNLY75A6N4ONOHGYRR4Q44DBWWMPHCAHJ3JJWIN7WUSFZ4CISDAYVMF).
It was computed without a node, and the factory gives the same one.

| Step | Who | Result |
|---|---|---|
| Mint 50 WMOCK | customer `GBXQR4XMM6RLFOOKELGDJKNFS2ECFXAQF3BHTNQ276WJADPTHDAQOB6K` | [`f00c3a65900231f53a7e0af34afad12725ada4930cbccb3aae5df2871b2e74f4`](https://stellar.expert/explorer/testnet/tx/f00c3a65900231f53a7e0af34afad12725ada4930cbccb3aae5df2871b2e74f4) |
| 25 WMOCK, a plain `transfer` to the deposit address, where nothing exists yet | customer | [`d1dc3f47fc2cbc1ee1a8a367c5ad4a7dca500cf7efcd3f7cc2f920697b4ce137`](https://stellar.expert/explorer/testnet/tx/d1dc3f47fc2cbc1ee1a8a367c5ad4a7dca500cf7efcd3f7cc2f920697b4ce137), ledger 6520874 |
| `sweep`: deploys the small contract there and moves the money to the recipient | third account `GBBO7P6KAWGNFSMV7QQL7POVBFYIJZ7RHHYNCTKEP27UPNB44QCEGUCD` | [`1745ae07c24a5609d22b19e18642f33c69d05682b6e460adfd8cfb6bc30cbeea`](https://stellar.expert/explorer/testnet/tx/1745ae07c24a5609d22b19e18642f33c69d05682b6e460adfd8cfb6bc30cbeea), ledger 6520876 |
| 25 WMOCK to the same address | customer | [`333aea7fcd8de32d1853f942090844bf11a244af161a6c3dfc25f868170a35f9`](https://stellar.expert/explorer/testnet/tx/333aea7fcd8de32d1853f942090844bf11a244af161a6c3dfc25f868170a35f9), ledger 6520877 |
| `sweep` again | third account | [`7e900fe7ad9bd11fb7765cea6241569fc84f674e495bea28b16324188acbc0aa`](https://stellar.expert/explorer/testnet/tx/7e900fe7ad9bd11fb7765cea6241569fc84f674e495bea28b16324188acbc0aa), ledger 6520878 |

Each `sweep` leaves a `credited` event of the factory with the id and the amount. The third account paid the network fees:
0.0050719 XLM for the first `sweep`, which deploys, and 0.0006994 XLM for the second. These are two measured
testnet fees, not a price list.

### The twin of the sample token

A customer pays the deployer's account under the id `10999763887797823610`, in the token that refuses the M address
`MBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICVGFHAL5ASW7IPJINI`.
The customer calls `transfer` of the twin instead, with that M address. The address of the twin was computed without a node, and the
factory opened it there.

| Step | Result |
|---|---|
| Mint 25 WMOCK to the customer `GDM2H66K2ONYSLA4D3TOVGSKPZSGO5EJQ6UQM57WV2XDAOPK65TTKHF7` | [`45943c2d7dda00bf9e93f017c96a177b40aa020c20d17254744ec1f913a8681c`](https://stellar.expert/explorer/testnet/tx/45943c2d7dda00bf9e93f017c96a177b40aa020c20d17254744ec1f913a8681c) |
| 25 WMOCK, a plain `transfer` of the twin | [`ed8af280283065c49f64948c1080a1a3b3340258798bf0c76061dea28d57be63`](https://stellar.expert/explorer/testnet/tx/ed8af280283065c49f64948c1080a1a3b3340258798bf0c76061dea28d57be63), ledger 6528502 |

The token moved from the customer to the recipient, and the twin holds nothing. Its `transfer` event names the id. The network fee was
0.0131526 XLM, one measured testnet fee and not a price list. No wallet was used: a script signed with a test key.

### A payment from a wallet

The send screen of Varial 5.55.0 sent the sample token from a new account to the deposit address of the customer 1042 of the
deployer's account. [wallets.md](wallets.md#the-run) shows the screen, and what it did with the twin.

| Step | Result |
|---|---|
| 1.5 WMOCK from `GDMQ7TC6UQVN4LETNMA72RL47K7SASTRE5DARADQ7NTGTCWK4KDT3H55` to the deposit address `CBXJ4S3MZR7665IGBE6VFWXVZWIWT6Y5FZYVXDIOWBLCDBFCEX6K4UMR`, signed and sent by the wallet | [`574e8c3179343afead87acce4886d36f6e32433fc6367e0f47e5658c85438414`](https://stellar.expert/explorer/testnet/tx/574e8c3179343afead87acce4886d36f6e32433fc6367e0f47e5658c85438414), ledger 6529925 |
| `sweep`, called by another account. The event names the customer | [`e797964d6afe465ee9f0e5968a7b67c07d577d4523f4a75fd39b4fddb4536d87`](https://stellar.expert/explorer/testnet/tx/e797964d6afe465ee9f0e5968a7b67c07d577d4523f4a75fd39b4fddb4536d87), ledger 6529945 |

A second new account used a [payment link](wallets.md#from-a-payment-link) for the same customer. The page prepared the call and the
wallet signed it.

| Step | Result |
|---|---|
| 1.5 WMOCK from `GDWHQ6IGX3ALQ6L5GBB2JNAOTNZXY7MFC7YWYXB6UGALIQOR6ALGTI6N` through the twin. Its event names the customer 1042 | [`611dcc6f927d34ecce4ed31e3c2d22c81c7b93cd6430726178221b03498e11e7`](https://stellar.expert/explorer/testnet/tx/611dcc6f927d34ecce4ed31e3c2d22c81c7b93cd6430726178221b03498e11e7), ledger 6535601 |

### Check it yourself

`npm run demo:testnet` repeats the run with a new payer key and a new id, funded by friendbot. The key stays in memory:
it is neither printed nor saved.
`npm run compare:testnet` does the same for the two sample tokens, `npm run demo:deposit` for the deposit address,
and `npm run demo:twin` for the twin.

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
