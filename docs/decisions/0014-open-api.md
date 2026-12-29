# 0014. The check and the atlas can be read from any site

- Status: accepted
- Date: 2026-12-30

## Context

A wallet that runs in a browser could not ask Wira about a token: without a CORS header the browser hides the answer. The
answers were also described only by TypeScript types.

## Decision

- **`GET /api/check` and `GET /api/atlas.json` send `Access-Control-Allow-Origin: *`,** also with an error, so that a
  wallet can tell "no such contract" from "ask again later". `Retry-After` is exposed. The answers are public and no
  cookie or key is read, so there is nothing another site could take.
- **`POST /api/demo/router` stays closed.** It starts testnet transactions and has few runs an hour.
- **Each answer has a `schema` number.** The atlas had one. The check now has its own, added by the web handler, so a
  token record is still the same in `wira check --json`, the atlas and the API.
- **The schemas in `docs/schema/` are closed.** An unknown field is refused, so a change in the code fails a test until
  the schema and its number are looked at. `ajv` compares them with the answers of the real routes. It is used by tests only.
- **The example for wallets is a file that the tests run,** `examples/check-before-send.ts`. The page and `docs/api.md`
  show that file.

## Consequences

- The limits do not change. A check asked by a browser counts against the address of that visitor. A server that asks for
  its users has one address and should keep a copy of the atlas.
- A new field raises the number, also when it breaks nobody.
