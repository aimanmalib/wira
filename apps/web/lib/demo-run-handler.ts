import type { FindClient } from "./client-ip";
import { customerNumber } from "./customer-number";
import { RunRefusedError, type Demo, type DemoRunService, type RunRefusal } from "./demo-run-service";
import { LINES, writeJsonLines } from "./json-lines";

export type RunRejection = RunRefusal | "unexpected_input" | "invalid_id" | "disabled";

interface Options<Step> {
  /** Runs for the customer number of the visitor, if there is one. */
  demo: (signal: AbortSignal, id?: bigint) => ReturnType<Demo<Step>>;
  /** Whether `?id=1042` may choose that number. */
  takesId?: boolean;
  service: DemoRunService;
  enabled: boolean;
  findClient: FindClient;
}

/**
 * POST /api/demo/router and POST /api/demo/deposit
 *
 * The scenario is fixed. The deposit demo takes one input, the customer number, as `?id=1042`. Answers one JSON object a
 * line, each sent as soon as its step is done.
 */
export function demoRunHandler<Step>({ demo, takesId = false, service, enabled, findClient }: Options<Step>) {
  return async (request: Request): Promise<Response> => {
    if (!enabled) return rejection(404, "disabled");
    const { search, searchParams } = new URL(request.url);
    const asked = takesId && searchParams.size === 1 ? searchParams.get("id") : null;
    if ((search !== "" && asked === null) || (await hasBody(request))) return rejection(400, "unexpected_input");
    const id = asked === null ? undefined : customerNumber(asked);
    if (id === null) return rejection(400, "invalid_id");
    const visit = new AbortController();
    const leave = () => visit.abort();
    try {
      const lines = service.start((signal) => demo(signal, id), findClient(request.headers), visit.signal);
      request.signal.addEventListener("abort", leave, { once: true });
      if (request.signal.aborted) leave();
      return new Response(writeJsonLines(lines, leave), { headers: LINES });
    } catch (error) {
      if (!(error instanceof RunRefusedError)) throw error;
      return rejection(429, error.reason, { "Retry-After": String(error.retryAfterSeconds) });
    }
  };
}

function rejection(status: number, error: RunRejection, headers: Record<string, string> = {}): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": LINES["Cache-Control"], ...headers } });
}

async function hasBody({ body }: Request): Promise<boolean> {
  if (!body) return false;
  const reader = body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return false;
    if (value.length === 0) continue;
    await reader.cancel();
    return true;
  }
}
