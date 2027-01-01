# Contract reference

Each public function of the five contracts, with who signs, what it publishes and how it fails. `npm run docs:contracts` writes this
page from the builds in [fixtures/own-wasm](../fixtures/own-wasm) and the source in [contracts](../contracts), and a unit test compares them.
What the contracts are for: [how-it-works.md](how-it-works.md). They are on testnet only and not audited: [limits.md](limits.md).

- **Signs** names the parameter whose address has to authorize the call. Where a payer signs, the same signature covers the `transfer`
  of the token that the contract makes. Whoever sends the transaction pays the network fee.
- **Amounts** are whole numbers in the smallest unit of the token.
- **Errors** arrive as `Error(Contract, #code)`. An error of the token passes through with its own number, so #2 can be
  the token's or the one in the table here. The log of the failed simulation names the contract.
- No contract has an administrator or an upgrade function.

## Set up the examples

They need the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) and no key of yours. Run in this order with
version 30.1.0 on 2027-01-01 (UTC), by `npm run demo:contracts`. The addresses are listed in [onchain.md](onchain.md).

```sh
export STELLAR_NETWORK=testnet
export STELLAR_ACCOUNT=wira-reader    # the name of the key that signs and pays the fees
CUSTOMER=MBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUAAAAAAAAAAH5MIOU    # customer 2027 of the recipient
RECIPIENT=GBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUMEJ
FACTORY=CBXUO7TOTOESRBN6UKHAXXDDTFPDMFUI2CKX2EMP7F7H5ZJHQMWBKFOL
DEPOSIT=CBUQOC2SKJTWYLTN4OY26ITFN6MU4GCZPWCPO57L5I5VPHRRHOBBBMGC
TWIN_FACTORY=CBMBKTEL4G4CDGBWEZ7HK2TPGTZAQSMDBZKIOJKG3S2DSW6JG77SYOMT
TWIN=CBJSWLIZ2O26MWZ3CWIAKVS4RPKXTPZHYXIXBEDPABF2LB5C3X64TSDH
ROUTER=CASYGVVVY4CRDJAQ32ANUCEE6DB474NIIHWIDAXQP7HPEHKEM43Q7M7G
WMOCK=CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL    # a mock token whose transfer refuses an M or W address
```

A test key, test XLM, and 6 WMOCK, which anyone can mint ([the mint](https://stellar.expert/explorer/testnet/tx/8c3a753ab025b05142f5990230c2f17149fff8acf9c42659adb4308965e1a07c)):

```sh
stellar keys generate wira-reader --network testnet --fund
stellar contract invoke --id "$WMOCK" -- mint --to wira-reader --amount 60000000
```

## Deposit factory

Gives each customer a plain address, and moves on what was paid there. Code: [contracts/deposit-factory/src/lib.rs](../contracts/deposit-factory/src/lib.rs).

| Function | Returns | Signs | What it does |
| --- | --- | --- | --- |
| `address_of(to: MuxedAddress)` | `Result<Address, Error>` | nobody | The plain address to show to the customer behind `to`. Nothing is deployed. |
| `sweep(token: Address, to: MuxedAddress)` | `Result<i128, Error>` | nobody | Moves what the customer's address holds in `token` to the base address of `to`, publishes the id, and returns the amount that arrived. |
| `__constructor(deposit_wasm: BytesN<32>)` | nothing | the deployer | Runs once, at deployment. `deposit_wasm` is the hash of the code that `sweep` deploys. |

| Event | Topics | Data | Published by |
| --- | --- | --- | --- |
| `Credited` | `"credited"`, `dest: Address`, `token: Address` | a map: `deposit: Address`, `amount: i128`, `to_muxed_id: u64` | `sweep` |

- `Credited.dest`: The base address that received the money.
- `Credited.deposit`: The plain address the customer paid.
- `Credited.amount`: How much the balance of `dest` grew, which is less than what was paid if the token charges a fee.

| Error | Name | Returned by | Meaning |
| --- | --- | --- | --- |
| #1 | `NotMuxed` | `address_of`, `sweep` | The address carries no id, so there is no customer to make an address for. |
| #2 | `FactoryIsDestination` | `address_of`, `sweep` | The factory could never pay the tokens out again. |
| #3 | `NothingArrived` | `sweep` | The balance of the base address did not grow. |

**The address to show to the customer. Nothing is sent**:

```sh
stellar contract invoke --id "$FACTORY" -- address_of --to "$CUSTOMER"
```

```text
"CBUQOC2SKJTWYLTN4OY26ITFN6MU4GCZPWCPO57L5I5VPHRRHOBBBMGC"
```

**The customer pays it with a plain transfer of the token** ([transaction](https://stellar.expert/explorer/testnet/tx/be6f77dc52b8e4684b351c973e7ca5974ad2f37abcf1f48ceaf7d5a42bfb7a14)):

```sh
stellar contract invoke --id "$WMOCK" -- transfer --from wira-reader --to "$DEPOSIT" --amount 15000000
```

**Anyone moves the money on, and the id is published** ([transaction](https://stellar.expert/explorer/testnet/tx/b1fd431eccc8685f96766c59e2573a4085809897dc4bcb97d5728449c1ee55e1)):

```sh
stellar contract invoke --id "$FACTORY" -- sweep --token "$WMOCK" --to "$CUSTOMER"
```

```text
"15000000"
```

## Deposit

The contract at the address of one customer. The factory deploys it in the first `sweep`, so nobody has to deploy it. Code: [contracts/deposit/src/lib.rs](../contracts/deposit/src/lib.rs).

| Function | Returns | Signs | What it does |
| --- | --- | --- | --- |
| `flush(token: Address)` | nothing | the factory, by calling it | Sends the whole balance of `token` to the owner. Only the factory may call this, so that each movement leaves a `credited` event. |
| `__constructor(factory: Address, owner: Address)` | nothing | the deployer | Runs once, in the first `sweep`. `owner` is the base address, the only one that the money can go to. |

**The interface of the contract that `sweep` deployed there**:

```sh
stellar contract info interface --id "$DEPOSIT"
```

```text
#[soroban_sdk::contractargs(name = "Args")]
#[soroban_sdk::contractclient(name = "Client")]
pub trait Contract {
    fn flush(env: soroban_sdk::Env, token: soroban_sdk::Address);
    fn __constructor(
        env: soroban_sdk::Env,
        factory: soroban_sdk::Address,
        owner: soroban_sdk::Address,
    );
}
```

## Twin factory

Opens one twin for each token. Code: [contracts/twin-factory/src/lib.rs](../contracts/twin-factory/src/lib.rs).

| Function | Returns | Signs | What it does |
| --- | --- | --- | --- |
| `open(token: Address)` | `Address` | nobody | Deploys the twin of `token` if it is not there yet, and returns its address. |
| `twin_of(token: Address)` | `Address` | nobody | The address of the twin of `token`, whether it is open or not. |
| `__constructor(twin_wasm: BytesN<32>)` | nothing | the deployer | Runs once, at deployment. `twin_wasm` is the hash of the code that `open` deploys. |

**The address of the twin of a token. Nothing is sent**:

```sh
stellar contract invoke --id "$TWIN_FACTORY" -- twin_of --token "$WMOCK"
```

```text
"CBJSWLIZ2O26MWZ3CWIAKVS4RPKXTPZHYXIXBEDPABF2LB5C3X64TSDH"
```

**Open it. This one is open already, so nothing is sent and the answer is its address**:

```sh
stellar contract invoke --id "$TWIN_FACTORY" -- open --token "$WMOCK"
```

```text
"CBJSWLIZ2O26MWZ3CWIAKVS4RPKXTPZHYXIXBEDPABF2LB5C3X64TSDH"
```

## Twin

A second contract for one token, whose `transfer` keeps the customer number. It holds nothing. Code: [contracts/twin/src/lib.rs](../contracts/twin/src/lib.rs).

| Function | Returns | Signs | What it does |
| --- | --- | --- | --- |
| `balance(id: Address)` | `i128` | nobody | What `id` holds in the token itself. |
| `decimals()` | `u32` | nobody | The decimals of the token. |
| `name()` | `String` | nobody | The token's name with a mark, so that a wallet that lists both shows which one keeps the id. |
| `symbol()` | `String` | nobody | The symbol of the token. |
| `token()` | `Address` | nobody | The token behind this twin. |
| `transfer(from: Address, to_muxed: MuxedAddress, amount: i128)` | nothing | `from` | Moves `amount` of the token itself. `from` authorizes this call with the id, and the token's own `transfer` below it. |
| `__constructor(token: Address)` | nothing | the deployer | Runs once, in `open`. `token` is the token behind the twin. |

| Event | Topics | Data | Published by |
| --- | --- | --- | --- |
| `Transfer` | `"transfer"`, `from: Address`, `to: Address` | one value: `amount: i128` | `transfer` |
| `TransferWithId` | `"transfer"`, `from: Address`, `to: Address` | a map: `amount: i128`, `to_muxed_id: u64` | `transfer` |

- `Transfer`: The event of a payment to an address without an id.
- `TransferWithId`: The event of a payment that carries an id. SEP-41 defines both forms.
- `TransferWithId.amount`: How much the balance of `to` grew, which is less than what was sent if the token charges a fee.

| Error | Name | Returned by | Meaning |
| --- | --- | --- | --- |
| #1 | `NonPositiveAmount` | `transfer` | The amount is zero or less. |
| #2 | `NothingReceived` | `transfer` | The balance of the destination did not grow. |
| #3 | `TwinIsDestination` | `transfer` | The twin could never pay the tokens out again. |

**The token behind the twin**:

```sh
stellar contract invoke --id "$TWIN" -- token
```

```text
"CBD55N6T4FQ5R45PYKYSW36CY5TIB7UQIGYABAWMTPTUXASBGMMUQITL"
```

**Its name, with the mark**:

```sh
stellar contract invoke --id "$TWIN" -- name
```

```text
"Wira sample token (mock), with customer id"
```

**Its symbol**:

```sh
stellar contract invoke --id "$TWIN" -- symbol
```

```text
"WMOCK"
```

**Its decimals**:

```sh
stellar contract invoke --id "$TWIN" -- decimals
```

```text
7
```

**The payer's balance, which is the one in the token**:

```sh
stellar contract invoke --id "$TWIN" -- balance --id wira-reader
```

```text
"45000000"
```

**Pay the customer number** ([transaction](https://stellar.expert/explorer/testnet/tx/d92ef5d74eeac9c3a78fcd55aee3f85abfae0b52e23609e1e9b32b7cae0d65b2)):

```sh
stellar contract invoke --id "$TWIN" -- transfer --from wira-reader --to_muxed "$CUSTOMER" --amount 15000000
```

## Router

One function that pays an M or W address in a token that only takes a plain one. It holds nothing. Code: [contracts/router/src/lib.rs](../contracts/router/src/lib.rs).

| Function | Returns | Signs | What it does |
| --- | --- | --- | --- |
| `pay(token: Address, from: Address, to: MuxedAddress, amount: i128)` | `Result<i128, Error>` | `from` | Moves `amount` of `token` from `from` to the base address of `to`, publishes the id of `to`, and returns the amount that arrived. `from` authorizes all four arguments, so nobody else can change the id. |

| Event | Topics | Data | Published by |
| --- | --- | --- | --- |
| `Routed` | `"routed"`, `dest: Address`, `token: Address` | a map: `from: Address`, `amount: i128`, `to_muxed_id: u64` | `pay` |

- `Routed`: Not called `transfer`, because explorers count every `transfer` event as a token movement.
- `Routed.dest`: The base address that was paid.
- `Routed.amount`: How much the balance of `dest` grew, which is less than what was sent if the token charges a fee.

| Error | Name | Returned by | Meaning |
| --- | --- | --- | --- |
| #1 | `NonPositiveAmount` | `pay` | The amount is zero or less. |
| #2 | `NotMuxed` | `pay` | The destination carries no id. Pay it with the token's own `transfer`. |
| #3 | `NothingReceived` | `pay` | The balance of the destination did not grow. |
| #4 | `RouterIsDestination` | `pay` | The router could never pay the tokens out again. |

**Pay the customer number** ([transaction](https://stellar.expert/explorer/testnet/tx/4dfb3b125138630444c69a5024a8a213d3c2479c1c7e579f105c13a4e3218262)):

```sh
stellar contract invoke --id "$ROUTER" -- pay --token "$WMOCK" --from wira-reader --to "$CUSTOMER" --amount 15000000
```

```text
"15000000"
```
