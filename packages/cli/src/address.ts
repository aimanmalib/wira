import { answerAddress, encodeMuxed, parseAddress, printable, type AddressAnswer } from "@wira/core";
import { loadAddressSources } from "@wira/core/address-files";
import { ExitCode, UsageError } from "./exit.js";
import { repoPath } from "./files.js";
import type { Flags } from "./flags.js";

export function runAddress(args: string[], flags: Flags): number {
  if (args.length === 0) return answerFor(flags);
  const [action, address, id] = args;
  const flag = Object.keys(flags)[0];
  if (flag !== undefined) throw new UsageError(`"address ${action}" does not take --${flag}`);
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

/** Which address one customer should pay. Reads files of this repository only. */
function answerFor({ token, to, id, network = "mainnet", json }: Flags): number {
  if (token === undefined || to === undefined || id === undefined) throw new UsageError('"address" needs --token, --to and --id');
  const answer = answerAddress(loadAddressSources(repoPath(".")), { token, to, id, network });
  console.log(json ? JSON.stringify(answer, null, 2) : describeAnswer(answer));
  return ExitCode.ok;
}

export function describeAnswer({ route, address, network, reason, evidence, call, twin }: AddressAnswer): string {
  const lines = [`route     ${route}`, `address   ${address ?? "none"}`, `network   ${network}`, `reason    ${printable(reason)}`];
  if (evidence) {
    const { kind, file, ledger, tx } = evidence;
    lines.push(`evidence  ${kind}${ledger === null ? "" : ` at ledger ${ledger}`}, ${file}`, ...tx.map((hash) => `tx        ${hash}`));
  }
  if (call) lines.push(`call      ${call.function} of ${call.contract}`, `  token   ${call.args.token}`, `  to      ${call.args.to}`);
  if (twin) {
    lines.push(`twin      ${twin.contract ?? "none"}`);
    if (twin.address) lines.push(`  to      ${twin.address}`);
    if (twin.memo) lines.push(`  or      ${twin.memo.address} with the memo ${twin.memo.memo}`);
    lines.push(`  reason  ${printable(twin.reason)}`);
  }
  return lines.join("\n");
}
