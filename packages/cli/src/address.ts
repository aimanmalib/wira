import { encodeMuxed, parseAddress } from "@wira/core";
import { ExitCode, UsageError } from "./exit.js";

export function runAddress(args: string[]): number {
  const [action, address, id] = args;
  if (action === "encode" && args.length === 3) {
    console.log(encodeMuxed(address!, id!));
    return ExitCode.ok;
  }
  if (action === "decode" && args.length === 2) {
    const parsed = parseAddress(address!);
    console.log(`kind  ${parsed.kind}`);
    if ("base" in parsed) console.log(`base  ${parsed.base}\nid    ${parsed.id}`);
    return ExitCode.ok;
  }
  throw new UsageError('Expected "address encode <address> <id>" or "address decode <address>"');
}
