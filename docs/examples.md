# Examples from the measurements

How a verdict is reached is in [method.md](method.md).

## Worked examples

One token for each result, with the values from its saved evidence. Every payment is a simulation of the smallest unit on
mainnet, from an address that received the token before. `npm run readme:examples` writes this section.

**`SolvBTC` refuses the payment.** Ledger 66255356, payer `GCRSQGJO…DVNZ3E`, id `4815162342`.
All answers: [the evidence file](../atlas/evidence/CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN.json).

| Step | Input | Answer |
|---|---|---|
| 1. Read the spec | `transfer(from: address, to: address, amount: i128)` | The destination is a plain `Address`, so an id should be refused |
| 2. Control: pay a contract | `CAS3J7GY…4XOWMA` | Works. Event data: `1` |
| 3. The same contract with the id | `WAS3J7GY…L43L2C` | Fails: `Error(WasmVm, InvalidAction)` |
| 4. Control: pay an account | `GAAZI4TC…OCCWN7` | Works. Event data: `1` |
| 5. The same account with the id | `MAAZI4TC…L42QWS` | Fails: `Error(WasmVm, InvalidAction)` |
| 6. Verdict | W `rejects`, M `rejects` | The payment works without the id and fails with it, and nothing else differs. So the id is what the token refuses. |

```sh
./wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN --holder GCRSQGJODU4HERIEJXVAXESW3W3RR2BT7AA65IYMTXECW64FZIDVNZ3E
```

**`XAUM` takes the payment and names the id.** Ledger 66255357, payer `CAXYSVTP…BCGGH4`, id `4815162342`.
All answers: [the evidence file](../atlas/evidence/CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO.json).

| Step | Input | Answer |
|---|---|---|
| 1. Read the spec | `transfer(from: address, to_muxed: muxed_address, amount: i128)` | The destination is a `MuxedAddress`, so an id should be accepted. Whether it is kept, the spec cannot say |
| 2. Control: pay a contract | `CAS3J7GY…4XOWMA` | Works. Event data: `amount: 1, to_muxed_id: void` |
| 3. The same contract with the id | `WAS3J7GY…L43L2C` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| 4. Control: pay an account | `GAAZI4TC…OCCWN7` | Works. Event data: `amount: 1, to_muxed_id: void` |
| 5. The same account with the id | `MAAZI4TC…L42QWS` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| 6. Verdict | W `tags_id`, M `tags_id` | Both payments work, and the event of the second names the id that was sent. The recipient can credit the right customer. |

```sh
./wira check CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO --holder CAXYSVTPAU6JLPI7V6XJWLFWIYMFIHHFF7D7QCFH2YB2Z4BSI3BCGGH4
```

**`CPAL` takes the payment and drops the id.** Ledger 66255357, payer `CCS4AZ5O…FHOQMJ`, id `4815162342`.
All answers: [the evidence file](../atlas/evidence/CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE.json).

| Step | Input | Answer |
|---|---|---|
| 1. Read the spec | `transfer(from: address, to: muxed_address, amount: i128)` | The destination is a `MuxedAddress`, so an id should be accepted. Whether it is kept, the spec cannot say |
| 2. Control: pay a contract | `CAS3J7GY…4XOWMA` | Works. Event data: `1` |
| 3. The same contract with the id | `WAS3J7GY…L43L2C` | Works. Event data: `1` |
| 4. Control: pay an account | `GAAZI4TC…OCCWN7` | Works. Event data: `1` |
| 5. The same account with the id | `MAAZI4TC…L42QWS` | Works. Event data: `1` |
| 6. Verdict | W `drops_id`, M `drops_id` | Both payments work, but the event of the second does not name the id. The money arrives and nothing says whose it is. |

```sh
./wira check CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE --holder CCS4AZ5ORM6VLLPJTJUFRNXWBMHOO3L5WHHRPL2ZMILE35ZDMQFHOQMJ
```

## Before and after the change

For a token team that can upgrade: two mock tokens on testnet, equal except for this change and their names. In the
second one, `transfer` takes `to_muxed: MuxedAddress`, and its event names the id when there is one. Both were measured by
the code behind `wira check`. `npm run readme:examples` writes this section from the saved answers.

|  | Before: `WMOCK` | After: `WMOCKM` |
| --- | --- | --- |
| Contract | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) | [`CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W`](https://stellar.expert/explorer/testnet/contract/CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W) |
| Source | [sample-legacy-token](../contracts/sample-legacy-token/src/lib.rs) | [sample-muxed-token](../contracts/sample-muxed-token/src/lib.rs) |
| Spec | `transfer(from: address, to: address, amount: i128)` | `transfer(from: address, to_muxed: muxed_address, amount: i128)` |
| Pay a contract | Works. Event data: `1` | Works. Event data: `1` |
| The same contract with an id | Fails: `Error(WasmVm, InvalidAction)` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| Pay an account | Works. Event data: `1` | Works. Event data: `1` |
| The same account with an id | Fails: `Error(WasmVm, InvalidAction)` | Works. Event data: `amount: 1, to_muxed_id: 4815162342`, which names the id |
| Verdict | W `rejects`, M `rejects` | W `tags_id`, M `tags_id` |
| Ledger | 6537776 | 6537777 |
| All answers | [sample_token.json](../fixtures/testnet/sample_token.json) | [sample_muxed_token.json](../fixtures/testnet/sample_muxed_token.json) |

A payment without an id works as before, and the event it leaves is the same. `npm run compare:testnet` repeats both
measurements with a new test key, then sends a payment with an id straight to the second token. The change line by line,
what it means for existing callers and how to test it: [fix.md](fix.md).

## Repeat it

`npm run readme:examples` writes both sections again, and `npm run check:numbers` fails when they differ from the saved answers.
