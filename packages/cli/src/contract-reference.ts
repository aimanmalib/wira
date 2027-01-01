/**
 * `docs/contracts.md`: the functions, events and errors of the contracts.
 *
 * Names, types and descriptions come from the spec inside each build in `fixtures/own-wasm`. Who signs, and which function
 * publishes an event or returns an error, is not in a spec, so that comes from the Rust source.
 */
import { Spec } from "@stellar/stellar-sdk/contract";
import { field, toPlain, type Json } from "@wira/core";
import { EXAMPLES, PREPARE, type ContractExample, type RecordedCalls } from "./contract-examples.js";

export const CONTRACTS_GUIDE = "docs/contracts.md";
export const TX_URL = "https://stellar.expert/explorer/testnet/tx/";

export interface ContractPage {
  /** Name of the crate in `contracts/`. */
  crate: string;
  title: string;
  intro: string;
  /** For what the source does not describe: functions, fields and errors by name. */
  notes: Record<string, string>;
}

export const CONTRACT_PAGES: ContractPage[] = [
  {
    crate: "deposit-factory",
    title: "Deposit factory",
    intro: "Gives each customer a plain address, and moves on what was paid there.",
    notes: { __constructor: "Runs once, at deployment. `deposit_wasm` is the hash of the code that `sweep` deploys." },
  },
  {
    crate: "deposit",
    title: "Deposit",
    intro: "The contract at the address of one customer. The factory deploys it in the first `sweep`, so nobody has to deploy it.",
    notes: { __constructor: "Runs once, in the first `sweep`. `owner` is the base address, the only one that the money can go to." },
  },
  {
    crate: "twin-factory",
    title: "Twin factory",
    intro: "Opens one twin for each token.",
    notes: { __constructor: "Runs once, at deployment. `twin_wasm` is the hash of the code that `open` deploys." },
  },
  {
    crate: "twin",
    title: "Twin",
    intro: "A second contract for one token, whose `transfer` keeps the customer number. It holds nothing.",
    notes: {
      __constructor: "Runs once, in `open`. `token` is the token behind the twin.",
      balance: "What `id` holds in the token itself.",
      decimals: "The decimals of the token.",
      symbol: "The symbol of the token.",
      Transfer: "The event of a payment to an address without an id.",
      NonPositiveAmount: "The amount is zero or less.",
    },
  },
  {
    crate: "router",
    title: "Router",
    intro: "One function that pays an M or W address in a token that only takes a plain one. It holds nothing.",
    notes: { NonPositiveAmount: "The amount is zero or less." },
  },
];

export interface ContractSource extends ContractPage {
  wasm: Uint8Array;
  rust: string;
}

interface Field {
  name: string;
  type: string;
  doc: string;
}

export const buildOf = (crate: string) => `${crate.replaceAll("-", "_")}.wasm`;

export function contractReference(sources: ContractSource[], variables: string, recorded: RecordedCalls): string {
  const examples = pairExamples(recorded);
  return `# Contract reference

Each public function of the five contracts, with who signs, what it publishes and how it fails. \`npm run docs:contracts\` writes this
page from the builds in [fixtures/own-wasm](../fixtures/own-wasm) and the source in [contracts](../contracts), and a unit test compares them.
What the contracts are for: [how-it-works.md](how-it-works.md). They are on testnet only and not audited: [limits.md](limits.md).

- **Signs** names the parameter whose address has to authorize the call. Where a payer signs, the same signature covers the \`transfer\`
  of the token that the contract makes. Whoever sends the transaction pays the network fee.
- **Amounts** are whole numbers in the smallest unit of the token.
- **Errors** arrive as \`Error(Contract, #code)\`. An error of the token passes through with its own number, so #2 can be
  the token's or the one in the table here. The log of the failed simulation names the contract.
- No contract has an administrator or an upgrade function.

## Set up the examples

They need the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) and no key of yours. Run in this order with
version ${recorded.cli} on ${recorded.recorded_at.slice(0, 10)} (UTC), by \`npm run demo:contracts\`. The addresses are listed in [onchain.md](onchain.md).

\`\`\`sh
${variables}
\`\`\`

A test key, test XLM, and 6 WMOCK, which anyone can mint ([the mint](${TX_URL}${recorded.mint_tx})):

\`\`\`sh
${PREPARE}
\`\`\`

${sources.map((source) => section(source, examples.filter(({ example }) => example.contract === source.crate))).join("\n\n")}
`;
}

interface Pair {
  example: ContractExample;
  call: RecordedCalls["calls"][number];
}

/** An example counts only with the record of exactly that command. */
function pairExamples({ calls }: RecordedCalls): Pair[] {
  if (calls.length !== EXAMPLES.length) throw new Error(`${EXAMPLES.length} examples, ${calls.length} recorded`);
  return EXAMPLES.map((example, index) => {
    const call = calls[index]!;
    if (call.command !== example.command) throw new Error(`not the recorded command: ${example.command}`);
    return { example, call };
  });
}

function section(source: ContractSource, examples: Pair[]): string {
  const { crate, title, intro } = source;
  const { functions, events, errors } = readSpec(source.wasm);
  const parts = [
    `## ${title}`,
    `${intro} Code: [contracts/${crate}/src/lib.rs](../contracts/${crate}/src/lib.rs).`,
    table(["Function", "Returns", "Signs", "What it does"], functions.map((f) => functionRow(source, f))),
  ];
  if (events.length > 0) parts.push(table(["Event", "Topics", "Data", "Published by"], events.map((e) => eventRow(source, e))), ...eventNotes(source, events));
  if (errors.length > 0) {
    parts.push(table(["Error", "Name", "Returned by", "Meaning"], errors.map(({ code, name, doc }) => [
      `#${code}`, `\`${name}\``, usersOf(source, functions, `Error::${name}\\b`), doc || note(source, name),
    ])));
  }
  return [...parts, ...examples.map(exampleText)].join("\n\n");
}

function functionRow(source: ContractSource, { name, inputs, output }: SpecFunction): string[] {
  const signer = signerOf(source.rust, name);
  if (signer && signer !== "factory" && !inputs.some((input) => input.name === signer)) throw new Error(`${name}: ${signer} is not a parameter`);
  return [
    `\`${name}(${inputs.map((input) => `${input.name}: ${input.type}`).join(", ")})\``,
    output ? `\`${output}\`` : "nothing",
    name === "__constructor" ? "the deployer" : signer === "factory" ? "the factory, by calling it" : signer ? `\`${signer}\`` : "nobody",
    source.notes[name] ?? describe(source, name),
  ];
}

function describe(source: ContractSource, name: string): string {
  return readSpec(source.wasm).functions.find((f) => f.name === name)!.doc || note(source, name);
}

function eventRow(source: ContractSource, event: SpecEvent): string[] {
  const { functions } = readSpec(source.wasm);
  const list = (fields: Field[]) => fields.map(({ name, type }) => `\`${name}: ${type}\``).join(", ");
  const topics = [...event.prefix.map((text) => `\`"${text}"\``), list(event.topics)].join(", ");
  return [`\`${event.name}\``, topics, event.map ? `a map: ${list(event.data)}` : `one value: ${list(event.data)}`, usersOf(source, functions, `\\b${event.name} \\{`)];
}

function eventNotes(source: ContractSource, events: SpecEvent[]): string[] {
  const lines = events.flatMap(({ name, doc, topics, data }) => [
    ...(doc || source.notes[name] ? [`- \`${name}\`: ${doc || source.notes[name]}`] : []),
    ...[...topics, ...data].filter((f) => f.doc).map((f) => `- \`${name}.${f.name}\`: ${f.doc}`),
  ]);
  return lines.length > 0 ? [lines.join("\n")] : [];
}

function exampleText({ example, call }: Pair): string {
  const sent = call.tx ? ` ([transaction](${TX_URL}${call.tx}))` : "";
  const output = call.output ? `\n\n\`\`\`text\n${call.output}\n\`\`\`` : "";
  return `**${example.title}**${sent}:\n\n\`\`\`sh\n${example.command}\n\`\`\`${output}`;
}

const note = (source: ContractSource, name: string): string => {
  const text = source.notes[name];
  if (!text) throw new Error(`${source.crate}: ${name} has no description, in the build or in CONTRACT_PAGES`);
  return text;
};

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.map((cell) => cell.replaceAll("|", "\\|")).join(" | ")} |`).join("\n");

// The Rust source

/** The body of a function, with the bodies of the private functions of the file that it calls. */
function bodyOf(rust: string, name: string): string {
  const body = new RegExp(`^( *)(?:pub )?fn ${name}\\([\\s\\S]*?\\n\\1\\}`, "m").exec(rust)?.[0];
  if (!body) throw new Error(`the source has no function ${name}`);
  const helpers = [...rust.matchAll(/^fn (\w+)/gm)].map(([, helper]) => helper!).filter((helper) => helper !== name);
  return [body, ...helpers.filter((helper) => new RegExp(`\\b${helper}\\(`).test(body)).map((helper) => bodyOf(rust, helper))].join("\n");
}

/** The address that has to authorize the call, or null when anyone may make it. */
export function signerOf(rust: string, name: string): string | null {
  return /(\w+)\.require_auth/.exec(bodyOf(rust, name))?.[1] ?? null;
}

function usersOf({ crate, rust }: ContractSource, functions: SpecFunction[], pattern: string): string {
  const users = functions.filter(({ name }) => new RegExp(pattern).test(bodyOf(rust, name)));
  if (users.length === 0) throw new Error(`${crate}: no function uses ${pattern}`);
  return users.map(({ name }) => `\`${name}\``).join(", ");
}

// The spec in a build

interface SpecFunction {
  name: string;
  doc: string;
  inputs: Field[];
  output: string | null;
}

interface SpecEvent {
  name: string;
  doc: string;
  prefix: string[];
  topics: Field[];
  data: Field[];
  /** The data is a map with the names of the fields, and otherwise the one value itself. */
  map: boolean;
}

export function readSpec(wasm: Uint8Array) {
  const entries = list(toPlain(Spec.fromWasm(Buffer.from(wasm)).entries));
  const of = (kind: string) => entries.flatMap((entry) => field(entry, kind) ?? []);
  const functions = of("function_v0").map((f): SpecFunction => ({
    ...described(f),
    inputs: list(field(f, "inputs")).map(typed),
    output: list(field(f, "outputs")).map(typeName)[0] ?? null,
  }));
  const isConstructor = ({ name }: SpecFunction) => Number(name === "__constructor");
  return {
    // The compiler gives them no order. The constructor is the one that a reader needs last.
    functions: functions.sort((a, b) => isConstructor(a) - isConstructor(b) || (a.name < b.name ? -1 : 1)),
    events: of("event_v0").map((e): SpecEvent => {
      const params = list(field(e, "params"));
      const at = (place: string) => params.filter((p) => field(p, "location") === place).map(typed);
      return { ...described(e), prefix: list(field(e, "prefix_topics")).map(String), topics: at("topic_list"), data: at("data"), map: field(e, "data_format") === "map" };
    }),
    errors: of("udt_error_enum_v0").flatMap((e) => list(field(e, "cases"))).map((c) => ({ ...described(c), code: Number(field(c, "value")) })),
  };
}

const list = (value: Json | undefined): Json[] => (Array.isArray(value) ? value : []);
// XDR-JSON writes a line break inside a text as a backslash and an n.
const described = (value: Json) => ({ name: String(field(value, "name")), doc: String(field(value, "doc") ?? "").replace(/\s*(?:\n|\\n)\s*/g, " ") });
const typed = (value: Json): Field => ({ ...described(value), type: typeName(field(value, "type")) });

const TYPES: Record<string, string> = { address: "Address", muxed_address: "MuxedAddress", string: "String", i128: "i128", u32: "u32", u64: "u64" };

/** A type as the Rust source writes it. */
function typeName(type: Json | undefined): string {
  if (typeof type === "string" && TYPES[type]) return TYPES[type];
  const bytes = field(field(type, "bytes_n"), "n");
  if (bytes !== undefined) return `BytesN<${String(bytes)}>`;
  const result = field(type, "result");
  const error = field(field(field(result, "error_type"), "udt"), "name");
  if (error !== undefined) return `Result<${typeName(field(result, "ok_type"))}, ${String(error)}>`;
  throw new Error(`a type without a name here: ${JSON.stringify(type)}`);
}
