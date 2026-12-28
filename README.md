# Wira

Which Stellar tokens can be paid to a muxed address (M or W), measured on mainnet.

Built for Stellar Hacks: Full Orbit, 14 to 29 December 2026. Work in progress.

## Check a token

Needs Node 22.12 or later. No key, account or funds: transfers are simulated, never submitted.

```sh
npm ci && npm run build
./wira check CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN
./wira verify --offline
```

`check` measures one token on mainnet. `verify --offline` derives the records in `fixtures/` again from their
recorded RPC answers. How a verdict is reached: [docs/decisions](docs/decisions).

## Built during the hackathon

The idea and a few feasibility simulations came before 14 December and are not in this repository.
Every line of code and every number here is produced during the event. Two things are not original
event work and are labelled when they land: the web app skeleton comes from my own Next.js template,
and the community files (code of conduct, issue templates) are copied from another of my repositories.

## License

Apache-2.0. See LICENSE.
