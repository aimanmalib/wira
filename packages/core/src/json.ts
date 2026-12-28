/** Any value after a JSON round trip. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/**
 * Turns SDK objects into plain JSON.
 *
 * XDR values in `@stellar/stellar-sdk` 17 serialise themselves with `toJSON`, following the XDR-JSON
 * naming (`contract_id`, `{ "i128": "1" }`). Reading that form keeps the parsers independent of the SDK
 * classes, and lets a recorded result be replayed with the same code that reads a live one.
 */
export function toPlain(value: unknown): Json {
  const text = JSON.stringify(value, (_key, inner: unknown) =>
    typeof inner === "bigint" ? inner.toString() : inner,
  );
  return text === undefined ? null : (JSON.parse(text) as Json);
}

/** Reads one field of a JSON object; undefined when the value is not an object or lacks the field. */
export function field(value: Json | undefined, key: string): Json | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return Object.hasOwn(value, key) ? value[key] : undefined;
}
