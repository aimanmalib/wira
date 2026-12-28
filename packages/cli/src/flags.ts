import type { parseArgs } from "node:util";

export const OPTIONS = {
  network: { type: "string" },
  holder: { type: "string" },
  rpc: { type: "string" },
  json: { type: "boolean" },
  save: { type: "string" },
  offline: { type: "boolean" },
  help: { type: "boolean", short: "h" },
} as const;

export type Flags = ReturnType<typeof parseArgs<{ options: typeof OPTIONS }>>["values"];
