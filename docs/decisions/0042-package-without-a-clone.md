# 0042. One file that runs without a clone

- Status: accepted
- Date: 2027-01-01
- Adds to: [0021](0021-axios-override.md)

## Context

Whoever wants to check one token had to clone the repository, install what the site and the tests need, and build. The packages
are not published on npm.

## Decision

- **`npm run pack:cli` writes `dist/wira-<version>.tgz`,** which `npm exec --allow-remote=root --package=<URL> -- wira …` runs.
  npm 12 refuses a package from a URL without that option, and npm 10 ignores it. The file is made to be attached to a release and is not committed.
- **The measurements are inside,** at the same paths as in the repository. `verify --offline` and `address` need no network.
- **The packages it uses are inside too,** copied from the installation that `package-lock.json` describes. npm ignores the
  `overrides` of a package that somebody installs. A shrinkwrap file did not help: npm 10 still installed `axios` 1.20.0 from a file.
- **The `package.json` of the Stellar SDK inside names the raised `axios`.** Otherwise npm finds that the version does not fit
  and may fetch the old one.
- **Left out:** types, source maps, the snapshots for the film, and the builds of the SDK for browsers, for CommonJS and for
  another HTTP client. Every other file of those packages stays, with its licence.
- **The script runs its own result** from an empty folder and a local URL, with an empty cache and a registry that does not answer. The gate
  runs the script.

## Consequences

- A new dependency of `packages/core` is packed without a change here. A dependency of `packages/cli` alone would have to be
  added, and the run from the empty folder fails until it is.
- A security fix in a dependency needs a new file, because npm does not update what is inside.
