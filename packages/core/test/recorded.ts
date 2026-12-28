import { readFileSync } from "node:fs";
import type { SimulationResponse } from "../src/simulate.js";

interface RecordedToken {
  symbol: string;
  contract: string;
  control: SimulationResponse;
  muxed: SimulationResponse;
}

/** Mainnet `simulateTransaction` results as plain JSON: 1 unit to a C address, then to the matching W address. */
export const recorded = JSON.parse(
  readFileSync(new URL("./recorded/transfers.json", import.meta.url), "utf8"),
) as { ledger: number; probe_id: string; tokens: Record<"xaum" | "solv" | "xlm", RecordedToken> };
