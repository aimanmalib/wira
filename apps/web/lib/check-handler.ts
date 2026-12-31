import { HEADERS, addressProblem, failures } from "./check-failure";
import type { CheckService } from "./check-service";
import type { FindClient } from "./client-ip";

/** Version of the answer, described in docs/schema/check.schema.json. It goes up when a field changes. */
export const CHECK_SCHEMA = 2;

interface Options {
  service: Pick<CheckService, "check">;
  networks: string[];
  findClient: FindClient;
  onError?: (error: unknown) => void;
}

/** GET /api/check?token=C…&network=mainnet */
export function checkHandler({ service, networks, findClient, onError = console.error }: Options) {
  const { failure, thrown } = failures(CHECK_SCHEMA, onError);
  return async (request: Request): Promise<Response> => {
    const query = new URL(request.url).searchParams;
    const token = query.get("token")?.trim() ?? "";
    const network = query.get("network") ?? "mainnet";
    if (token !== "" && !networks.includes(network)) return failure(400, "unknown_network");
    const problem = addressProblem(token);
    if (problem) return failure(400, problem);
    try {
      const answer = await service.check(network, token, findClient(request.headers));
      return Response.json({ schema: CHECK_SCHEMA, ...answer }, { headers: HEADERS });
    } catch (error) {
      return thrown(error);
    }
  };
}
