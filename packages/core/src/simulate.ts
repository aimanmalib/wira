import { field, toPlain, type Json } from "./json.js";

/** One simulated `transfer`. */
export interface SimulationOutcome {
  ok: boolean;
  /** Short host error, such as `Error(WasmVm, InvalidAction)`; null when the simulation succeeded. */
  error: string | null;
  /** Data of the token's own `transfer` event as XDR-JSON; null when it failed or emitted none. */
  event_data: Json;
}

/** Two simulations that differ only in the destination: the plain address, then the same address with an id. */
export interface SimulationPair {
  control: SimulationOutcome;
  muxed: SimulationOutcome;
}

/** The two fields of a `simulateTransaction` response that matter here. */
export interface SimulationResponse {
  error?: string;
  events?: unknown;
}

export function readSimulation(token: string, response: SimulationResponse): SimulationOutcome {
  if (response.error !== undefined) {
    return { ok: false, error: shortError(response.error), event_data: null };
  }
  return { ok: true, error: null, event_data: transferEventData(token, response.events) };
}

/**
 * Data of the last `transfer` event emitted by `token` itself.
 *
 * Diagnostic events, events of other contracts and events of rolled back calls are ignored: a token may
 * call other tokens during a transfer, and their ids say nothing about this one.
 */
export function transferEventData(token: string, events: unknown): Json {
  const list = toPlain(events);
  if (!Array.isArray(list)) return null;
  const own = list.filter((entry) => {
    const event = field(entry, "event");
    const topics = field(field(field(event, "body"), "v0"), "topics");
    return (
      field(entry, "in_successful_contract_call") === true &&
      field(event, "type") === "contract" &&
      field(event, "contract_id") === token &&
      Array.isArray(topics) &&
      field(topics[0], "symbol") === "transfer"
    );
  });
  const last = field(field(field(own.at(-1), "event"), "body"), "v0");
  return field(last, "data") ?? null;
}

/**
 * The `to_muxed_id` carried by transfer event data, or null when it is absent or empty.
 *
 * A muxed destination gives a `u64`. Any other type is returned with its type name, so it can never be
 * mistaken for the id that was sent.
 */
export function muxedIdOf(eventData: Json): string | null {
  const value = tagOf(eventData);
  if (value === null) return null;
  const id = field(value, "u64");
  return id === undefined ? JSON.stringify(value) : String(id);
}

/** The value of `to_muxed_id` with its type, such as `{ "u64": "36" }`; null when it is absent or empty. */
export function tagOf(eventData: Json): Json {
  const entries = field(eventData, "map");
  if (!Array.isArray(entries)) return null;
  const entry = entries.find((e) => field(field(e, "key"), "symbol") === "to_muxed_id");
  const value = field(entry, "val");
  return value === undefined || value === "void" ? null : value;
}

/** Keeps `Error(Type, Code)` from a host error; the rest is a long diagnostic log. */
export function shortError(message: string): string {
  const match = /Error\([A-Za-z]+, [^)]+\)/.exec(message);
  return match ? match[0] : (message.split("\n", 1)[0] ?? "").trim() || "unknown error";
}
