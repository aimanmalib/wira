# Fix your token: one type, one name, one event

For a team whose token refuses an M or W address, or takes the payment and drops the id, and that can upgrade its
contract. The change below was made to a mock token on testnet and measured before and after. The same guide is on
[the site](https://wira.sasateguh.com/fix).

A token that takes only plain addresses works as designed. Whether to change it is the choice of its team.

## The change

[sample-legacy-token](../contracts/sample-legacy-token/src/lib.rs) and
[sample-muxed-token](../contracts/sample-muxed-token/src/lib.rs) are the same contract, except for this:

```diff
@@ -5,7 +5,8 @@
 #![no_std]

 use soroban_sdk::{
-    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address, Env, String,
+    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address, Env, MuxedAddress,
+    String,
 };

 /// Ledgers close about every five seconds.
@@ -35,6 +36,17 @@
     pub amount: i128,
 }

+/// The event of a payment that carries an id. SEP-41 defines both forms.
+#[contractevent(topics = ["transfer"])]
+pub struct TransferWithId {
+    #[topic]
+    pub from: Address,
+    #[topic]
+    pub to: Address,
+    pub amount: i128,
+    pub to_muxed_id: u64,
+}
+
 #[contractevent(data_format = "single-value")]
 pub struct Mint {
     #[topic]
@@ -54,7 +66,7 @@
         Mint { to, amount }.publish(&env);
     }

-    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
+    pub fn transfer(env: Env, from: Address, to_muxed: MuxedAddress, amount: i128) {
         from.require_auth();
         check_positive(&env, amount);
         let left = Self::balance(env.clone(), from.clone()) - amount;
@@ -62,8 +74,12 @@
             panic_with_error!(&env, Error::InsufficientBalance);
         }
         write_balance(&env, &from, left);
+        let (to, id) = (to_muxed.address(), to_muxed.id());
         credit(&env, &to, amount);
-        Transfer { from, to, amount }.publish(&env);
+        match id {
+            Some(to_muxed_id) => TransferWithId { from, to, amount, to_muxed_id }.publish(&env),
+            None => Transfer { from, to, amount }.publish(&env),
+        }
     }

     pub fn balance(env: Env, id: Address) -> i128 {
```

1. The import adds `MuxedAddress`.
2. A second event carries the id. It has the same name, `transfer`, and the same topics. Its data is a map with `amount`
   and `to_muxed_id`.
   [SEP-41](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0041.md#transfer-event) allows both
   forms.
3. The destination of `transfer` becomes a `MuxedAddress`, and its name becomes `to_muxed`.
   **Call the parameter `to_muxed`. Varial offers a customer number only when it [finds that name](https://github.com/stellar/freighter/blob/bad38ffc05714e10d5ea2298c2cec180337e25f2/extension/src/helpers/muxedAddress.ts#L51-L61).**
   SEP-41 calls the parameter `to`, and a contract can use either name.
4. The function splits the destination. The balance goes to the base address, and the event names the id if there is one.

The two files also differ in the comment at the top, the name of the struct, the token's name and symbol, and the unit
tests. `npm run readme:examples` writes the diff and the reports on this page, and `npm run check:numbers` fails when
they no longer match the sources, the builds and the saved measurements.

**If your token already takes a `MuxedAddress` and drops the id,** the type is there. What is missing is the event, and the name if
it is another one.

Two things the sample does not have, and your token may:

- Code that uses the destination for something else, such as an allow list, a fee or a hook, needs the base address:
  `to.address()`.
- `transfer_from` keeps a plain `Address` as its destination in SEP-41, so nothing changes there.

## What changes for existing callers

| Caller | After the change |
|---|---|
| A wallet or contract that pays a plain G or C address | Nothing. The same call works and leaves the same event: the amount alone |
| A payment to an M or W address | It used to fail. Now it works, and the event names the id |
| An indexer that reads `transfer` events | A payment with an id has a map as its data, not a bare amount. The indexer has to read both forms. [packages/core/src/deposits.ts](../packages/core/src/deposits.ts) does |
| A payer, or a smart wallet with rules about whom it pays | The authorization covers the muxed address with its id, so nobody else can change the id. A rule that reads the destination has to know that type too |
| Balances | They stay under the base address. No stored data changes, and ids have no balances of their own |
| Generated clients | The spec of `transfer` changes, so generate them again. In Rust, a call with a plain `&Address` still compiles. A client that passes arguments by name, such as the TypeScript bindings or `stellar contract invoke`, says `to_muxed` where it said `to` |

The [unit tests of the sample](../contracts/sample-muxed-token/src/lib.rs) hold the event of a plain payment, the event
with an id for M and W, the balances and the authorization.

## Test it before and after

You need a clone of this repository and Node 22.12 or later: `npm ci && npm run build`.

**1. Measure the token as it is.** This is the first sample token on testnet, which refuses both kinds of address. The
simulation sends nothing. `--holder` names an address with a balance to pay from. No signature is needed. Without it, Wira
looks for one among the latest transfers.

```text
$ ./wira check CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL --network testnet --holder GDAVG52SWD23W5ECT5XZ6TU3DRMIPY2XZNAISM5TYO2L3OJIXQEM3C53
WMOCK (Wira sample token (mock))
contract   CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL
ledger     6537776

W address  Rejects [simulation]
M address  Rejects [simulation]

spec       transfer(address, address, i128)
holder     GDAVG52SWD23W5ECT5XZ6TU3DRMIPY2XZNAISM5TYO2L3OJIXQEM3C53
recipient  CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC
pay to C   succeeds
pay to W   fails: Error(WasmVm, InvalidAction)
recipient  GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H
pay to G   succeeds
pay to M   fails: Error(WasmVm, InvalidAction)

Reproduce: ./wira check CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL --network testnet --holder GDAVG52SWD23W5ECT5XZ6TU3DRMIPY2XZNAISM5TYO2L3OJIXQEM3C53
```

**2. Test the changed contract.** Start from the tests of the sample. This needs Rust:

```console
$ cd contracts && cargo test --locked -p sample-muxed-token
running 4 tests
test test::a_plain_payment_emits_the_same_event_as_before ... ok
test test::credits_the_base_address_and_names_the_id ... ok
test test::refuses_overdrafts_and_non_positive_amounts ... ok
test test::the_payer_authorizes_the_id ... ok

test result: ok. 4 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out
```

**3. Read the build before you deploy it.** `--wasm` takes the file that `stellar contract build` made, and needs no
network, address or key. These are the builds of the two samples:

```text
$ ./wira check --wasm fixtures/own-wasm/sample_legacy_token.wasm
file       fixtures/own-wasm/sample_legacy_token.wasm
wasm hash  e9960d73efd1002fccfaae4aa5429a0f2004875170cc063fd553bae4d90e69c3

W address  Rejects (spec only)
M address  Rejects (spec only)

spec       transfer(address, address, i128)
parameter  to: Varial 5.55.0 offers no customer number. It looks for the name to_muxed.
note       Read from the spec in the file. The contract was not run.
note       A payment to an M or W address will fail, because transfer takes a plain address.

$ ./wira check --wasm fixtures/own-wasm/sample_muxed_token.wasm
file       fixtures/own-wasm/sample_muxed_token.wasm
wasm hash  0c61571dc6bb5de4ba266127bd40113bdacbaf18b723dbcc73e25530bad4e9fe

W address  Accepts by spec, id not confirmed
M address  Accepts by spec, id not confirmed

spec       transfer(address, muxed_address, i128)
parameter  to_muxed: Varial 5.55.0 finds the name it looks for, so it offers a customer number.
note       Read from the spec in the file. The contract was not run.
note       Whether the event names the id, the spec cannot say. Deploy to testnet and run wira check there.
```

The exit code is 1 for the first and 0 for the second, so it can stop a release. It is 2 when the file is not a contract
build, or has no standard `transfer`. This check reads only the declared type and
the name of the destination. The line `parameter` says what Varial does with that name, and it does not change the exit code. A
token that takes the payment and drops the id gets 0 too, which is why the next step runs the contract.

**4. Deploy the new build to testnet, mint a few tokens to an address, and measure that contract.** This is the second
sample token:

```text
$ ./wira check CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W --network testnet --holder GDAVG52SWD23W5ECT5XZ6TU3DRMIPY2XZNAISM5TYO2L3OJIXQEM3C53
WMOCKM (Wira sample token, changed (mock))
contract   CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W
ledger     6537777

W address  Accepts and tags the id [simulation]
M address  Accepts and tags the id [simulation]

spec       transfer(address, muxed_address, i128)
holder     GDAVG52SWD23W5ECT5XZ6TU3DRMIPY2XZNAISM5TYO2L3OJIXQEM3C53
recipient  CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC
pay to C   succeeds
pay to W   succeeds, transfer event carries id 4815162342
recipient  GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H
pay to G   succeeds
pay to M   succeeds, transfer event carries id 4815162342

Reproduce: ./wira check CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W --network testnet --holder GDAVG52SWD23W5ECT5XZ6TU3DRMIPY2XZNAISM5TYO2L3OJIXQEM3C53
```

To stop a release on the wrong answer, add `--fail-on rejects,rejects_static,drops_id`. The exit code is then 1 for the
first token and 0 for the second. [The action](api.md#a-check-in-your-workflow) does the same in a GitHub workflow.

**5. After you upgrade on mainnet, measure once more** with `./wira check <contract>`. The [badge](api.md#a-badge-for-your-token)
changes with the next scan of the atlas, not at the upgrade.

To see the whole comparison with a new test key, and a payment with an id sent straight to the second token, run
`npm run compare:testnet`.

## Recorded answers

| | Before | After |
|---|---|---|
| Contract on testnet | [`CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL`](https://stellar.expert/explorer/testnet/contract/CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL) | [`CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W`](https://stellar.expert/explorer/testnet/contract/CBJ6CVZ7NHGK4DFEPTGSD34ZEMJDAJ5UOAQZAZJ7ZZ24BKJ7XRBOBV3W) |
| All answers | [sample_token.json](../fixtures/testnet/sample_token.json) | [sample_muxed_token.json](../fixtures/testnet/sample_muxed_token.json) |
| Payment with an id | refused in simulation, so none was sent | [`bb1248cc46fdba07fb66af2ca2dd21fd78def41624ba7c4fc8b4110cc3741cc2`](https://stellar.expert/explorer/testnet/tx/bb1248cc46fdba07fb66af2ca2dd21fd78def41624ba7c4fc8b4110cc3741cc2) |
| Sent from Varial 5.55.0 to an M address | refused by the wallet: [the screen](wallets.md#the-run) | [`d182039d702ab88ae2b9d3b14c6ea0778d9bc4fc4d2a2d331410f288d1f2cd78`](https://stellar.expert/explorer/testnet/tx/d182039d702ab88ae2b9d3b14c6ea0778d9bc4fc4d2a2d331410f288d1f2cd78), and the event names the customer |

`./wira verify --offline` derives both verdicts again from the saved answers.

## Limits

- **This is not an audit.** Both tokens are mocks: open minting, no allowances, no burn. The sample shows the change and
  is not a token to copy. Have your own change reviewed.
- **The upgrade is your decision, and your work.** The two samples are separate contracts, so no upgrade was tried here.
  The Stellar docs describe [how to upgrade a contract](https://developers.stellar.org/docs/build/guides/conventions/upgrading-contracts).
- **A contract that cannot be upgraded cannot take this change.** A payment through [its twin](how-it-works.md#the-twin-of-a-token)
  leaves such a token as it is. The twin is on testnet only and not audited.
- **Tell the services that index your token first.** A reader that expects only an amount can miss a payment with an id.
- Testnet is reset from time to time. After that the two contracts are gone, and the saved answers stay.
