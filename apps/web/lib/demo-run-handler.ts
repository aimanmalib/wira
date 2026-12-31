import type { FindClient } from "./client-ip";
import { customerNumber } from "./customer-number";
import { RunRefusedError, type Demo, type DemoRunService, type RunRefusal } from "./demo-run-service";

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
      return new Response(stream(lines, leave), {
        headers: { ...HEADERS, "Content-Type": "application/x-ndjson; charset=utf-8" },
      });
    } catch (error) {
      if (!(error instanceof RunRefusedError)) throw error;
      return rejection(429, error.reason, { "Retry-After": String(error.retryAfterSeconds) });
    }
  };
}

/** `no-transform` also keeps proxies from holding the lines back to compress them. */
const HEADERS = { "Cache-Control": "no-store, no-transform" };

function rejection(status: number, error: RunRejection, headers: Record<string, string> = {}): Response {
  return Response.json({ error }, { status, headers: { ...HEADERS, ...headers } });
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

function stream(lines: AsyncGenerator<unknown, void, undefined>, leave: () => void): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let gone = false;
  return new ReadableStream({
    // Reads the lines to the end, also for a visitor who has left: that is what gives the place back.
    async start(controller) {
      for await (const line of lines) if (!gone) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      if (!gone) controller.close();
    },
    cancel() {
      gone = true;
      leave();
    },
  });
}
