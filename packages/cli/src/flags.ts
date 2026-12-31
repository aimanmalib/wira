import type { parseArgs } from "node:util";

export const OPTIONS = {
  network: { type: "string" },
  token: { type: "string" },
  to: { type: "string" },
  id: { type: "string" },
  holder: { type: "string" },
  recipient: { type: "string", multiple: true },
  "fail-on": { type: "string" },
  wasm: { type: "string" },
  rpc: { type: "string" },
  json: { type: "boolean" },
  save: { type: "string" },
  offline: { type: "boolean" },
  all: { type: "boolean" },
  sample: { type: "string" },
  ledger: { type: "string" },
  markdown: { type: "boolean" },
  out: { type: "string" },
  help: { type: "boolean", short: "h" },
} as const;

export type Flags = ReturnType<typeof parseArgs<{ options: typeof OPTIONS }>>["values"];
