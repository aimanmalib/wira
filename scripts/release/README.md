# wira

Which Stellar tokens can be paid to a muxed address (M or W), and which address to give each customer.

This package is the `wira` command with the measurements it needs: the atlas of mainnet, the evidence behind it, and
the test of the contracts. Source, method and limits: https://github.com/aimanmalib/wira

```sh
wira try <token contract>
wira check <token contract>
wira verify --offline
wira address --token <token contract> --to <G or C address> --id <customer number>
```

Needs Node 22.12 or later. `try` and `check` only simulate payments on public endpoints, and the other two need no network.
The Stellar SDK is inside, without its builds for browsers and CommonJS, and with a newer `axios` than it names:
https://github.com/aimanmalib/wira/blob/main/docs/decisions/0021-axios-override.md. The package is attached to a release on GitHub and is not published on npm.
