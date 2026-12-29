#!/usr/bin/env node
// Entry of the `wira` and `stellar-wira` commands. It is committed, so npm can link it before the first build.
import { existsSync } from "node:fs";

const main = new URL("../dist/main.js", import.meta.url);
if (existsSync(main)) {
  await import(main.href);
} else {
  console.error("Not built yet. Run: npm ci && npm run build");
  process.exitCode = 1;
}
