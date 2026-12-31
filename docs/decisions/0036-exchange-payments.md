# 0036. The need is shown with payments into exchanges

- Status: accepted
- Date: 2026-12-31
- Replaces: in [0010](0010-deposit-tags.md), the place of the XLM and USDC count in the README

## Context

The README said that about one XLM or USDC transfer in ten carries a deposit tag. That count mixes deposits with every other
payment, so it did not say who depends on a tag. An exchange does: its customers share an address.

## Decision

- **`npm run demand:exchanges` reads the addresses that a public directory tags `exchange` and `memo-required`,** and the latest
  payments into each of them. It counts those with a memo or a muxed id. Tags, limits and endpoints are in `wira.config.json`.
- **One address is read over more pages.** Kraken says in public that all its accounts use it, so there the shared address is a
  statement of the exchange and not of the directory.
- **The count is tied to a ledger.** `-- --check` reads the same addresses at the same ledger and exits with 1 when the result differs.
- **Each name is in `docs/demand.md` only.** A label in the directory is not a statement by the exchange.
- **The XLM and USDC count stays** in `docs/demand.md`, with its command.

## Consequences

- The share is high because these addresses ask for a memo. It shows how their owners tell customers apart. It does not say how
  often a payment is lost, and no exchange took part.
- No exchange takes a custom token yet, as far as these addresses show. The 38,540 transfers of the 35 tokens in the 100,000
  ledgers before ledger 66281156 were read, and none went to one of them. That sentence stands wherever the share does.
- Only classic payments are counted. A payment by contract call into one of these addresses is not in the number.
- A closed account of the directory has no payments and is left out.
