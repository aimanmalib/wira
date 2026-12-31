import { AddressError, ContractNotFoundError, RpcUnreachableError, parseAddress } from "@wira/core";
import { CheckTimeoutError, RateLimitedError } from "./check-service";
import { ANY_ORIGIN } from "./cors";

/** What went wrong, for a program to read. The page has a sentence for each. */
export type CheckFailure =
  | "missing_token"
  | "invalid_address"
  | "account_address"
  | "muxed_address"
  | "unknown_network"
  | "not_found"
  | "rate_limited"
  | "unreachable"
  | "timeout"
  | "failed";

/** Every answer may be read by a page on any site, and none is kept on the way. */
export const HEADERS = { ...ANY_ORIGIN, "Cache-Control": "no-store" };

/** What is wrong with the address of a token before anybody looks for it, or null. */
export function addressProblem(token: string): CheckFailure | null {
  if (token === "") return "missing_token";
  try {
    const { kind } = parseAddress(token);
    if (kind === "C") return null;
    return kind === "G" ? "account_address" : "muxed_address";
  } catch (error) {
    if (error instanceof AddressError) return "invalid_address";
    throw error;
  }
}

/** Answers that name what went wrong, and nothing about the cause. `schema` is the version of the answer. */
export function failures<Failure extends string = CheckFailure>(schema: number, onError: (error: unknown) => void) {
  const failure = (status: number, error: Failure | CheckFailure, headers: Record<string, string> = {}): Response =>
    Response.json({ schema, error }, { status, headers: { ...HEADERS, ...headers } });
  /** For an error of the service. `onError` gets the ones that nobody expected. */
  const thrown = (error: unknown): Response => {
    if (error instanceof ContractNotFoundError) return failure(404, "not_found");
    if (error instanceof RateLimitedError) return failure(429, "rate_limited", { "Retry-After": String(error.retryAfterSeconds) });
    if (error instanceof CheckTimeoutError) return failure(502, "timeout");
    if (error instanceof RpcUnreachableError) return failure(502, "unreachable");
    onError(error);
    return failure(500, "failed");
  };
  return { failure, thrown };
}
