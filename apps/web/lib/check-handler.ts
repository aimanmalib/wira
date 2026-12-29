import { AddressError, ContractNotFoundError, RpcUnreachableError, parseAddress } from "@wira/core";
import { CheckTimeoutError, RateLimitedError, type CheckService } from "./check-service";
import type { FindClient } from "./client-ip";
import { ANY_ORIGIN } from "./cors";

/** Version of the answer, described in docs/schema/check.schema.json. It goes up when a field changes. */
export const CHECK_SCHEMA = 2;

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

interface Options {
  service: Pick<CheckService, "check">;
  networks: string[];
  findClient: FindClient;
  onError?: (error: unknown) => void;
}

/** GET /api/check?token=C…&network=mainnet */
export function checkHandler({ service, networks, findClient, onError = console.error }: Options) {
  return async (request: Request): Promise<Response> => {
    const query = new URL(request.url).searchParams;
    const token = query.get("token")?.trim() ?? "";
    const network = query.get("network") ?? "mainnet";
    if (token === "") return failure(400, "missing_token");
    if (!networks.includes(network)) return failure(400, "unknown_network");
    try {
      const { kind } = parseAddress(token);
      if (kind === "G") return failure(400, "account_address");
      if (kind !== "C") return failure(400, "muxed_address");
      const answer = await service.check(network, token, findClient(request.headers));
      return Response.json({ schema: CHECK_SCHEMA, ...answer }, { headers: HEADERS });
    } catch (error) {
      if (error instanceof AddressError) return failure(400, "invalid_address");
      if (error instanceof ContractNotFoundError) return failure(404, "not_found");
      if (error instanceof RateLimitedError) {
        return failure(429, "rate_limited", { "Retry-After": String(error.retryAfterSeconds) });
      }
      if (error instanceof CheckTimeoutError) return failure(502, "timeout");
      if (error instanceof RpcUnreachableError) return failure(502, "unreachable");
      onError(error);
      return failure(500, "failed");
    }
  };
}

const HEADERS = { ...ANY_ORIGIN, "Cache-Control": "no-store" };

function failure(status: number, error: CheckFailure, headers: Record<string, string> = {}): Response {
  return Response.json({ schema: CHECK_SCHEMA, error }, { status, headers: { ...HEADERS, ...headers } });
}
