import { HEADERS, addressProblem, failures, type CheckFailure } from "./check-failure";
import type { CheckService } from "./check-service";
import type { FindClient } from "./client-ip";
import { customerNumber } from "./customer-number";
import { NoHolderError, type TryAnswer } from "./try-answer";

/** Version of the answer, described in docs/schema/try.schema.json. It goes up when a field changes. */
export const TRY_SCHEMA = 1;

export type TryFailure = CheckFailure | "invalid_id" | "no_holder";

interface Options {
  service: Pick<CheckService<TryAnswer>, "check">;
  /** The customer number when the question names none. */
  usualId: string;
  findClient: FindClient;
  onError?: (error: unknown) => void;
}

/** GET /api/try?token=C…&id=1042 */
export function tryHandler({ service, usualId, findClient, onError = console.error }: Options) {
  const { failure, thrown } = failures<TryFailure>(TRY_SCHEMA, onError);
  return async (request: Request): Promise<Response> => {
    const query = new URL(request.url).searchParams;
    const token = query.get("token")?.trim() ?? "";
    const problem = addressProblem(token);
    if (problem) return failure(400, problem);
    const id = customerNumber(query.get("id") ?? usualId);
    if (id === null) return failure(400, "invalid_id");
    try {
      const answer = await service.check(String(id), token, findClient(request.headers));
      return Response.json({ schema: TRY_SCHEMA, ...answer }, { headers: HEADERS });
    } catch (error) {
      return error instanceof NoHolderError ? failure(404, "no_holder") : thrown(error);
    }
  };
}
