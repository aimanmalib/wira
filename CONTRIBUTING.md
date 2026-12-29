# Contributing

Thanks for helping.

## Set up

Node 22.12 or later. Rust is needed only for the contracts; `contracts/rust-toolchain.toml` names the version.

```sh
npm ci
npm run gate                      # types, unit tests, recorded measurements, figures, site build
npm run test:live                 # three tokens on mainnet, simulated
(cd contracts && cargo test)
```

## Before you open a pull request

- Run `npm run gate`. CI runs the same script.
- A change to how a verdict is reached needs a unit test that fails without it, and a line in
  [decision 0002](docs/decisions/0002-evidence-and-verdicts.md).
- Endpoints, limits and token lists go in `wira.config.json`; the text of the site goes in `apps/web/messages/en.json`.
- Figures come from the atlas. `npm run check:numbers` compares them.
- Describe tokens in neutral words. Refusing a muxed address is a choice, not a fault.
- Do not add the contract code of other teams.
- One topic for each pull request. Say how you tested it.

## A token has changed, or a verdict looks wrong

Open an issue with the output of `./wira check <contract> --json`.

## Security

See [SECURITY.md](SECURITY.md).

By contributing you agree that your contribution is licensed under the [Apache License 2.0](LICENSE) and that you follow
the [Code of Conduct](CODE_OF_CONDUCT.md).
