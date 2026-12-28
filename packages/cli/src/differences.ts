import { isDeepStrictEqual } from "node:util";
import type { Json } from "@wira/core";

/** One line per field that differs between a saved object and the one derived again. */
export function differences(saved: Json, replayed: Json): string[] {
  const before = saved as Record<string, Json>;
  const after = replayed as Record<string, Json>;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !isDeepStrictEqual(before[key], after[key]))
    .map((key) => `${key}: saved ${JSON.stringify(before[key])}, replayed ${JSON.stringify(after[key])}`);
}
