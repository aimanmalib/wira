# API for wallets

Four addresses answer in JSON, so a wallet can ask before the payer signs, and a service can ask which address to show. You need no
key, and a page on any site can call them from the browser. They only read: nothing is sent to the network.

| Address | Answer | Schema |
|---|---|---|
| `GET /api/check?token=<contract>` | One token, simulated on mainnet when you ask. Add `network=testnet` for a testnet token | [check.schema.json](schema/check.schema.json) |
| `GET /api/address?token=<contract>&to=<address>&id=<id>` | Which address this customer should pay. Add `network=testnet` for a sample token | [address.schema.json](schema/address.schema.json) |
| `GET /api/try?token=<contract>&id=<id>` | One unit of the token, paid on mainnet in a simulation, as the token is today and with the contracts of Wira | [try.schema.json](schema/try.schema.json) |
| `GET /api/atlas.json` | Every token of the last scan. The same file as [atlas/mainnet.json](../atlas/mainnet.json) | [atlas.schema.json](schema/atlas.schema.json) |

## Two calls

```sh
CONTRACT=CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN
curl "https://wira.sasateguh.com/api/check?token=$CONTRACT"
```

```sh
curl "https://wira.sasateguh.com/api/atlas.json"
```

Each answer, also an error, carries `Access-Control-Allow-Origin: *`.

## The answers

The first call returned this on 2026-12-29. It is the whole answer, with line breaks added:

```json
{
  "schema": 2,
  "contract": "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN",
  "ledger": 66256343,
  "kind": "custom",
  "symbol": "SolvBTC",
  "name": "Solv BTC",
  "decimals": 8,
  "wasm_hash": "f11078394fd06b3992b4274611a7c47809707bdce61254cffa6dd40fcaad364f",
  "label": null,
  "activity": null,
  "static": {
    "transfer_params": [
      "address",
      "address",
      "i128"
    ],
    "to_type": "address",
    "sep41_shape": true
  },
  "dynamic": {
    "holder": "CCNXGPE4AQCSNEBZO3XJDKKDI3CRLYMVS6UWBBTVDLALLWMJEXBORQ2A",
    "holders_tried": 1,
    "contract_dest": {
      "to": "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
      "control": {
        "ok": true,
        "error": null,
        "event_data": {
          "i128": "1"
        }
      },
      "muxed": {
        "ok": false,
        "error": "Error(WasmVm, InvalidAction)",
        "event_data": null
      }
    },
    "account_dest": {
      "to": "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7",
      "control": {
        "ok": true,
        "error": null,
        "event_data": {
          "i128": "1"
        }
      },
      "muxed": {
        "ok": false,
        "error": "Error(WasmVm, InvalidAction)",
        "event_data": null
      }
    }
  },
  "verdict": {
    "w": "rejects",
    "m": "rejects"
  },
  "basis": {
    "w": "simulation",
    "m": "simulation"
  },
  "conflict": false,
  "reproduce": "./wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN --holder CCNXGPE4AQCSNEBZO3XJDKKDI3CRLYMVS6UWBBTVDLALLWMJEXBORQ2A",
  "notes": [],
  "checked_at": "2026-12-29T19:40:22.467Z",
  "cache": "hit"
}
```

The second call returns the published atlas. It starts like this, and `tokens` holds one record for each token, in the same
form as above:

```text
{"schema":3,"network":"mainnet","generated_at":"2026-12-29T18:19:47.646Z","ledger":66255376,"rpc_hosts":["mainnet.sorobanrpc.com","rpc.lightsail.network","soroban-rpc.mainnet.stellar.gateway.fm","stellar.api.onfinality.io"],"window":{"from_ledger":66155353,"to_ledger":66255353
```

`verdict.w` is the result for a W address and `verdict.m` for an M address. `dynamic` holds the simulations: `control`
pays the plain address, and `muxed` pays the same address with an id. `to` is that address. `/api/check` adds `schema`,
`checked_at`, and `cache`, which is `hit` when a recent answer is repeated. `symbol` and `name` are whatever the contract
answers, so escape them before you show them. Every field is described in [token.schema.json](schema/token.schema.json).

| Verdict | What to tell the payer |
|---|---|
| `tags_id` | Nothing. The id arrives with the payment |
| `drops_id` | The payment would arrive, and nothing on it would say whose it is |
| `rejects` | The payment would fail |
| `rejects_static` | The payment should fail. The contract declares a plain address, and no plain payment worked to compare with |
| `accepts_static` | It is not confirmed that the id arrives. No plain payment worked to compare with |
| `not_sep41` | This contract does not have the `transfer` function of a fungible token |
| `unknown` | The evidence contradicts itself. Treat the token as not checked |

## Check before you send

[examples/check-before-send.ts](../examples/check-before-send.ts) returns a sentence for the payer, or `null` when the id
will arrive:

```ts
const WIRA = "https://wira.sasateguh.com";

/** What to tell the payer before they sign, or null when the id will arrive with the payment. */
export async function warningBeforeSend(token: string, to: string): Promise<string | null> {
  const kind = to.startsWith("W") ? "w" : to.startsWith("M") ? "m" : null;
  if (kind === null) return null; // A plain address carries no id.

  const unchecked = "This token could not be checked. Send a small amount first.";
  const response = await fetch(`${WIRA}/api/check?${new URLSearchParams({ token })}`).catch(() => null);
  if (!response?.ok) return unchecked;
  const answer = (await response.json()) as { schema: number; verdict: { w: string; m: string } };
  if (answer.schema !== 2) return unchecked;

  switch (answer.verdict[kind]) {
    case "tags_id":
      return null;
    case "drops_id":
      return "The payment would arrive without its id. The receiver may not know it is yours.";
    case "rejects":
    case "rejects_static":
      return "This token cannot be paid to this kind of address.";
    default:
      return "It is not confirmed that the id arrives with this token. Send a small amount first.";
  }
}
```

## Which address should a customer pay?

`GET /api/address` takes the token, the address that should hold the money, and the id of the customer. This asks for XAUM.
The recipient is an example, so put your own there before you show the answer to anyone:

```sh
CONTRACT=CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO
TREASURY=GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7
curl "https://wira.sasateguh.com/api/address?token=$CONTRACT&to=$TREASURY&id=7"
```

The whole answer, with line breaks added:

```json
{
  "schema": 1,
  "route": "direct",
  "address": "MAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCAAAAAAAAAAAA7SBC",
  "network": "mainnet",
  "reason": "The token names the id of this M address in its event. The customer pays it with a normal transfer.",
  "evidence": {
    "kind": "simulation",
    "file": "atlas/mainnet.json",
    "ledger": 66255357,
    "tx": []
  },
  "call": null,
  "twin": {
    "factory": null,
    "contract": null,
    "address": null,
    "memo": null,
    "reason": "A payment through the twin of this token named the id in a test. The twin is not on mainnet yet, so there is no address to give.",
    "evidence": {
      "kind": "test",
      "file": "atlas/routes.json",
      "ledger": 66274153,
      "tx": []
    }
  }
}
```

| `route` | `address` | What to do |
|---|---|---|
| `direct` | The W or M address | The customer pays it with a normal transfer, and the event of the token names the id |
| `deposit` | A plain address of this customer alone | The customer pays it with a normal transfer. Then anyone calls `sweep` with the values in `call`, which moves the money on and names the id |
| `router` | `null` | For software that calls contracts itself: the payer calls `pay` with the values in `call`, `from` and `amount`. The contract in `call` is not an address to send tokens to |
| `none` | `null` | No way to pay an id worked in the test |
| `not_measured` | `null` | The token was not tested. `reason` has the command that measures what it does with an id |

`twin` is a second way, for each token where it worked in the test. The [twin](limits.md#the-twin-of-a-token) of a token is a contract with
the same balances, whose `transfer` moves the token itself and names the id:

| Field of `twin` | What it is |
|---|---|
| `contract` | The twin. The customer calls its `transfer` from an app that calls contracts. Not an address to send to. The [send screen of one wallet](wallets.md#the-run) did not pay it, and the [payment link](wallets.md#from-a-payment-link) of the site does |
| `address` | The M or W address to pay with the twin. Do not pay it with the token itself, which can drop the id |
| `memo` | The same payment as a G address and a memo, for an app that turns the memo into the id of an M address. In a contract call without that step the memo is lost. `null` when the recipient is a contract |
| `factory` | Opens the twin with `open(token)`. Anyone can call it, and nothing happens when the twin is open |
| `reason`, `evidence` | As above, for this way |

- **An address is given only for a proven way.** On mainnet the ways come from [a test](routes.md) on the code and balances of the
  tokens. Nothing was sent in it.
- **The deposit factory, the router and the twin factory are not on mainnet.** For a mainnet token with `deposit` or `router`, `address`
  and `call` are `null`, and so are the four addresses of `twin`. Each `reason` says so.
- **An address belongs to one network.** A C address does not say which, so check `network`. With `network=testnet` the API answers for the
  two sample tokens in [onchain.md](onchain.md).
- Status 400 comes with `invalid_token`, `invalid_to`, `invalid_id` or `unknown_network` in `error`. The recipient has to be a G or C
  address, and the id a whole number below 2^64. Send it as text: a JavaScript number is not exact above 2^53.
- The answer comes from files, so it does not count against the limit of the checks.

`./wira address --token <contract> --to <address> --id <id> --json` gives the same answer from a clone, without a network. The example
is in [examples/address-for-customer.ts](../examples/address-for-customer.ts), for the page of a service that takes deposits:

```ts
const WIRA = "https://wira.sasateguh.com";

/** The address a deposit page shows to one customer, or null when this token has none yet. */
export async function addressForCustomer(token: string, treasury: string, customer: bigint): Promise<string | null> {
  const question = new URLSearchParams({ token, to: treasury, id: String(customer), network: "mainnet" });
  const response = await fetch(`${WIRA}/api/address?${question}`);
  if (!response.ok) throw new Error(`Wira answered with status ${response.status}`);
  const answer = (await response.json()) as { schema: number; route: string; address: string | null; network: string };
  if (answer.schema !== 1 || answer.network !== "mainnet") throw new Error("This answer is not one this page knows");

  switch (answer.route) {
    case "direct": // An M or W address. The transfer names the customer.
    case "deposit": // An address of this customer alone. Call sweep after a payment, then credit the id it names.
      return answer.address;
    default: // The payer would have to call the router, or nothing is known to work.
      return null;
  }
}
```

## A try with the contracts of Wira

The contracts are not on mainnet. A public node can still run them there: one simulated call brings the builds along, creates the
contracts, pays one unit of the token to a customer in each way, and is forgotten.

```sh
curl "https://wira.sasateguh.com/api/try?token=$CONTRACT&id=1042"
```

| Field | Meaning |
|---|---|
| `today` | The token as it is: `plain` is a payment to a plain address, `muxed` one to an address with the number inside |
| `with_wira` | `deposit` is a payment to an address of this customer alone, `twin` one through a twin of the token |
| `arrived`, `named`, `error` | The balance of the recipient grew. An event has the customer number. What the contract said when it failed |
| `signed_by` | Who would have to sign a real payment: `payer`, `nobody` or `others`. No signature is checked in a simulation |
| `ledger`, `seconds` | When it ran and how long it took |

- **No address of the simulation is in the answer.** The contracts exist inside that call alone, and money sent to such an address could be lost.
- Without `id` the customer number is 1042. The two payments through the twin, to a contract and to an account, both have to work.
- The payer is somebody who holds the token now. When nobody is found, the answer is `no_holder`. The limits are those of a check.
- `GET /api/try/all` tries every custom token of the atlas for customer 1042. It sends one JSON object a line as the answers come,
  `{"token":"C…","today":false,"with_wira":true}`, and ends with `{"ended":"done","ledger":…,"seconds":…,"checked_at":"…"}` or with
  `{"ended":"failed"}`. There is one run at a time: everybody who asks watches the same one, and it is kept as long as a check.
- From a clone, `./wira try <contract>` does the same, and `./wira try --all` every custom token of the atlas.

## A badge for your token

`https://wira.sasateguh.com/badge/<contract>.svg` is an image with the result of the last scan. In the README of a token:

```md
[![muxed address support](https://wira.sasateguh.com/badge/CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN.svg)](https://wira.sasateguh.com/token/CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN)
```

| Badge | Meaning |
|---|---|
| `muxed: tags id` | A payment to a W or M address works, and its event names the id |
| `muxed: drops id` | The payment works, and its event does not name the id |
| `muxed: rejects` | The payment fails |
| `muxed: rejects (by spec)`, `muxed: accepts (by spec)` | The contract declares it, and no simulation confirmed it |
| `muxed: W …, M …` | The two kinds of address have different results |
| `muxed: not measured` | The token is not in the atlas. `/api/check` can measure it |

The badge reads the atlas, so it changes with the next scan and not when you upgrade the contract. Its title gives the
ledger. A copy is kept for up to 1 hour. An address that is not a contract gets status 400.

## A check in your workflow

The action [wira-check](../.github/actions/wira-check/action.yml) measures the token on each run and does not use this
site. It builds the tool from this repository on the runner, so it needs Linux or macOS and Node 22.12 or later:

```yaml
- uses: actions/setup-node@v7
  with:
    node-version: 22
- uses: aimanmalib/wira/.github/actions/wira-check@v1.1.0
  with:
    token: C... # your token contract
    network: testnet
    fail-on: rejects,rejects_static,drops_id
```

| Input | Meaning |
|---|---|
| `token` | The token contract. Required |
| `network` | `mainnet` or `testnet`. Without it, `mainnet` |
| `fail-on` | The [verdicts](#the-answers) that fail the job, separated by commas. Without it, the three in the example. `none` only reports |

The outputs `w` and `m` hold the verdicts, and the job summary shows the evidence. Wrong input fails the job. When no
public RPC endpoint answers, the action leaves a notice, the job goes on and both outputs are empty. In any other CI, use
`./wira check <contract> --fail-on rejects,rejects_static,drops_id`. It exits with 1 when a verdict is one of these.

## Errors

From `/api/check` and `/api/try`, every other status has the same `schema` and a code in `error`, for example `{"schema":2,"error":"not_found"}`.

| Status | `error` | Meaning |
|---|---|---|
| 400 | `missing_token`, `invalid_address`, `account_address`, `muxed_address`, `unknown_network` | The request is wrong. Asking again gives the same answer |
| 400 | `invalid_id` | From `/api/try`: the id is not a whole number below 2^64 |
| 404 | `not_found` | There is no contract at this address on that network |
| 404 | `no_holder` | From `/api/try`: nobody was found who holds the token, so nobody can pay it |
| 429 | `rate_limited` | Too many checks. The `Retry-After` header gives the seconds to wait |
| 500 | `failed` | The check stopped on an answer it could not read |
| 502 | `unreachable`, `timeout` | The public RPC endpoints did not answer in time. Ask again in a minute |

## Limits

- One IP address can start 10 new measurements a minute, and the site runs 4 at a time. A server with many users should
  keep a copy of the atlas.
- An answer is kept for 10 minutes. A repeated one does not count against the limit.
- A check takes 2 to 30 seconds, and stops after 30. Let the payer continue when no answer comes.
- `schema` goes up when a field is added, removed or changes its meaning.
- The atlas does not refresh by itself. Compare its `ledger` with the current one.
- `GET /api/healthz` answers `{"status":"ok","ledger":…}` while the site is up. The ledger is that of the atlas it serves. It says
  nothing about the public RPC endpoints.
- One person runs this service, on one server and without a promise of uptime. To depend on nobody, run
  `./wira check <contract> --json` or the site from a clone.

A verdict is about compatibility at the ledger shown. See [limits.md](limits.md) for what it does not tell you.
