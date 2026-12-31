/** Reads one JSON value a line, as soon as its line is complete. */
export async function* readJsonLines<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T, void, undefined> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = rest.split("\n");
      rest = lines.pop()!;
      for (const line of lines) if (line !== "") yield JSON.parse(line) as T;
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** `no-transform` also keeps proxies from holding the lines back to compress them. */
export const LINES = { "Cache-Control": "no-store, no-transform", "Content-Type": "application/x-ndjson; charset=utf-8" };

/** Writes one JSON value a line, each as soon as it is there. `leave` is called when the reader has gone. */
export function writeJsonLines(lines: AsyncGenerator<unknown, void, undefined>, leave = () => {}): ReadableStream<Uint8Array> {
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
