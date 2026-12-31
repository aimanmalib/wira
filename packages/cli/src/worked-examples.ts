/** The step by step examples in `docs/examples.md`, written from the saved evidence so that no value in them is typed by hand. */
import { field, muxedIdOf, printable, type Json, type SavedMeasurement, type SimulationOutcome, type Verdict } from "@wira/core";

export const EXAMPLES = "docs/examples.md";
const HEADING = "## Worked examples";

/** What each simulated verdict follows from. A verdict from the spec alone has no pair to show. */
const REASONS: Partial<Record<Verdict, { title: string; reason: string }>> = {
  rejects: {
    title: "refuses the payment",
    reason: "The payment works without the id and fails with it, and nothing else differs. So the id is what the token refuses.",
  },
  tags_id: {
    title: "takes the payment and names the id",
    reason: "Both payments work, and the event of the second names the id that was sent. The recipient can credit the right customer.",
  },
  drops_id: {
    title: "takes the payment and drops the id",
    reason: "Both payments work, but the event of the second does not name the id. The money arrives and nothing says whose it is.",
  },
};

const SPEC_MEANING = {
  address: "The destination is a plain `Address`, so an id should be refused",
  muxed_address: "The destination is a `MuxedAddress`, so an id should be accepted. Whether it is kept, the spec cannot say",
};

export function workedExamples(measurements: SavedMeasurement[]): string {
  return measurements.map(workedExample).join("\n\n");
}

function workedExample({ evidence, record }: SavedMeasurement): string {
  const { contract, verdict, dynamic } = record;
  const { contract_dest: w, account_dest: m, holder } = dynamic;
  const explained = REASONS[verdict.w];
  const declared = record.static?.to_type;
  if (!explained || verdict.w !== verdict.m || !declared || declared === "other" || !w || !m || !holder) {
    throw new Error(`${contract}: an example needs a pair of simulations for W and for M that lead to one verdict`);
  }
  const muxed = { w: evidence.contract_dest!.muxed.to, m: evidence.account_dest!.muxed.to };
  const rows = [
    ["1. Read the spec", code(signature(evidence.transfer_spec)), SPEC_MEANING[declared]],
    ["2. Control: pay a contract", code(short(w.to)), outcome(w.control)],
    ["3. The same contract with the id", code(short(muxed.w)), outcome(w.muxed)],
    ["4. Control: pay an account", code(short(m.to)), outcome(m.control)],
    ["5. The same account with the id", code(short(muxed.m)), outcome(m.muxed)],
    ["6. Verdict", `W ${code(verdict.w)}, M ${code(verdict.m)}`, explained.reason],
  ];
  return `**${code(record.symbol ?? "?")} ${explained.title}.** Ledger ${record.ledger}, payer ${code(short(holder))}, id ${code(evidence.probe.id)}.
All answers: [the evidence file](../atlas/evidence/${contract}.json).

| Step | Input | Answer |
|---|---|---|
${rows.map((row) => `| ${row.join(" | ")} |`).join("\n")}

\`\`\`sh
${record.reproduce}
\`\`\``;
}

export function outcome({ ok, error, event_data }: SimulationOutcome): string {
  if (!ok) return `Fails: ${code(error ?? "unknown error")}`;
  const id = muxedIdOf(event_data);
  return `Works. Event data: ${code(plain(event_data))}${id === null ? "" : ", which names the id"}`;
}

/** `transfer(from: address, to: address, amount: i128)`, with the names the contract gives. */
export function signature(spec: Json): string {
  const inputs = field(spec, "inputs");
  const list = Array.isArray(inputs) ? inputs : [];
  return `transfer(${list.map((input) => `${String(field(input, "name"))}: ${String(field(input, "type"))}`).join(", ")})`;
}

/** Event data without the type of each value: `1`, or `amount: 1, to_muxed_id: void`. */
function plain(value: Json | undefined): string {
  const map = field(value, "map");
  if (Array.isArray(map)) return map.map((entry) => `${plain(field(entry, "key"))}: ${plain(field(entry, "val"))}`).join(", ");
  if (typeof value !== "object" || value === null) return String(value ?? "none");
  const values = Object.values(value);
  return values.length === 1 && typeof values[0] !== "object" ? String(values[0]) : JSON.stringify(value);
}

function short(address: string): string {
  return `${address.slice(0, 8)}…${address.slice(-6)}`;
}

/** Names and errors come from contracts: they may not end the code span or the table cell. */
export function code(text: string): string {
  return `\`${printable(text).replace(/[`|]/g, "")}\``;
}

/** The page with the examples in place. */
export function placeExamples(page: string, examples: string): string {
  return placeSection(page, HEADING, `${INTRODUCTION}\n\n${examples}`);
}

/** Replaces what stands between a heading and the next one. */
export function placeSection(page: string, heading: string, body: string): string {
  const start = page.indexOf(`\n${heading}\n`);
  const length = page.slice(start + heading.length + 1).search(/\n#{2,3} /);
  if (start === -1 || length === -1) throw new Error(`${EXAMPLES} needs the heading "${heading}", and another after it`);
  return `${page.slice(0, start)}\n${heading}\n\n${body}\n${page.slice(start + heading.length + 1 + length)}`;
}

const INTRODUCTION = `One token for each result, with the values from its saved evidence. Every payment is a simulation of the smallest unit on
mainnet, from an address that received the token before. \`npm run readme:examples\` writes this section.`;
