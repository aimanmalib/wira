# 0024. Dark colours, the film on the page, and the states of a check

- Status: accepted
- Date: 2026-12-30

## Context

The site had light colours only. The film was a link in the README. A running or failed check was one line of text.

## Decision

- **Dark follows the device, and a button in the header overrides it.** The choice is kept in the browser. A choice that
  equals the setting of the device is dropped, so the page follows the device again.
- **Both sets of colours are in `apps/web/design/tokens.json`.** `scripts/tokens.mjs` stops the build when text in either
  set has a contrast under 4.5, or when a colour has no dark value. A browser test measures the text of four pages as drawn.
- **Yellow still marks the id, and only the id.** Text on yellow has a colour of its own (`on-id`), which stays dark.
- **The film is loaded from YouTube only after a press.** Until then the page shows a few silent seconds of it from our own
  server, played once when they come into view, and not at all for visitors who ask for less motion.
- **A failed check keeps the result that was there, says so, and offers to try once more** when the same question can
  succeed later. After a rate limit the button waits as long as the server asked. A running check counts the seconds.

## Consequences

- A new film needs `bash apps/web/scripts/film.sh <film.mp4> <YouTube id> <first second> <length>`, then the new id and
  length in `film` of `apps/web/site.config.json`. The files are named after the id, so no cache can serve the old ones.
- The share card is always drawn in light colours.
