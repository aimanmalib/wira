# 0008. Hosting

- Status: accepted
- Date: 2026-12-29

## Context

`/api/check` measures on request, so the site needs a server. It runs on a shared machine behind Traefik and Cloudflare.

## Decision

- **One container, built from the root `Dockerfile`.** The site reads files outside `apps/web`, so the whole repository is
  the build context. The image holds the standalone output of Next.js and no package manager.
- **The container gets half a CPU, 512 MB, a read-only file system and no capabilities.** It has no secrets and no volumes.
- **`deploy/deploy.sh` builds an export of HEAD**, starts it, and asks the public address before it calls a version live.
  A version that fails goes back to the one before. `--rollback` does the same by hand, and a stopped container keeps the
  previous image on the machine.
- **What is particular to the machine stays out of the repository**, in `~/.config/wira/deploy.env`.
- **`X-Robots-Tag` is set by the proxy from `deploy/site.conf`.** The site stays out of search engines until this repository
  is public. Letting them in is a change of route (`--route`), not a new image.
- **The proxy compresses.** Pages are sent with `no-transform`, which stops the CDN from adding scripts and also from
  compressing.

## Consequences

- Answers kept by `/api/check` are lost with each deploy.
- One container is replaced by the next, so a deploy interrupts the site for a few seconds.
