#!/usr/bin/env node
import { AddressError, encodeMuxed, parseAddress } from "@wira/core";

const USAGE = `Usage:
  wira address encode <G or C address> <id>
  wira address decode <address>`;

/** Returns the text to print. Throws AddressError when the input is not a usable address or id. */
function run(args: string[]): string | undefined {
  const [command, action, address, id, ...rest] = args;
  if (command !== "address" || address === undefined || rest.length > 0) return undefined;
  if (action === "encode" && id !== undefined) return encodeMuxed(address, id);
  if (action === "decode" && id === undefined) {
    const parsed = parseAddress(address);
    const lines = [`kind  ${parsed.kind}`];
    if ("base" in parsed) lines.push(`base  ${parsed.base}`, `id    ${parsed.id}`);
    return lines.join("\n");
  }
  return undefined;
}

try {
  const output = run(process.argv.slice(2));
  if (output === undefined) {
    console.error(USAGE);
    process.exitCode = 2;
  } else {
    console.log(output);
  }
} catch (error) {
  if (!(error instanceof AddressError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
