/** Texts and figures about tokens that run the same contract code, so that none of them is typed by hand. */
import { VERDICT_LABELS, groupBuilds, printable, summarizeBuilds, type Atlas, type Build } from "@wira/core";
import { loadConfig } from "./files.js";
import { cell } from "./markdown.js";

const summary = (atlas: Atlas) => summarizeBuilds(atlas, loadConfig().builds.busiest);

/** `show` makes a symbol or a project name safe for the place it is printed in. */
export function buildsHeadline(atlas: Atlas, show: (text: string) => string = printable): string {
  const { builds, busiest, busiest_share, busiest_refusing, drops } = summary(atlas);
  const refuse = busiest_refusing === busiest.length ? "each of them refuses" : `${busiest_refusing} of them refuse`;
  const names = busiest.map(({ tokens, projects }) => {
    const symbols = list(tokens.map(({ symbol }) => show(symbol ?? "unnamed")));
    return projects.length === 0 ? symbols : `${symbols} (${list(projects.map(show))})`;
  });
  const sentences = [
    `The ${atlas.totals.custom_tokens} custom tokens run on ${builds.length} builds of contract code.`,
    `The ${busiest.length} busiest builds emitted ${busiest_share}% of the custom-token transfers counted, and ${refuse} both M and W: ${names.join("; ")}.`,
  ];
  if (drops.same_build > 1) sentences.push(`${drops.same_build} of the ${drops.tokens} tokens that drop the id share one build.`);
  const conflicts = builds.filter(({ conflict }) => conflict);
  if (conflicts.length > 0) {
    sentences.push(`The same code gave different verdicts for these tokens: ${conflicts.map(({ tokens }) => list(tokens.map(({ symbol }) => show(symbol ?? "unnamed")))).join("; ")}.`);
  }
  return sentences.join(" ");
}

export function buildsTable(atlas: Atlas): string {
  return `| Build | Tokens | Project | Transfers | Percent of transfers | W | M |
|---|---|---|---|---|---|---|
${groupBuilds(atlas).map(row).join("\n")}`;
}

function row({ wasm_hash, tokens, projects, unlabelled, transfers, share_of_transfers, verdicts }: Build): string {
  const project = [...projects.map(cell), ...(unlabelled === 0 ? [] : [projects.length === 0 ? "unlabelled" : `${unlabelled} unlabelled`])];
  const each = (side: "w" | "m") => [...new Set(verdicts.map((verdict) => VERDICT_LABELS[verdict[side]]))].join("; ");
  const cells = [
    wasm_hash === null ? "no hash" : `\`${wasm_hash.slice(0, 8)}…\``,
    `${tokens.length}: ${tokens.map(({ symbol }) => cell(symbol ?? "?")).join(", ")}`,
    project.join(", "),
    transfers,
    share_of_transfers === 0 && transfers > 0 ? "under 0.1" : share_of_transfers,
    each("w"),
    each("m"),
  ];
  return `| ${cells.join(" | ")} |`;
}

/** The statements about builds that a text may make. */
export function buildFacts(atlas: Atlas) {
  const { builds, busiest, busiest_share, drops } = summary(atlas);
  return {
    pairs: [`${drops.same_build} of ${drops.tokens}`],
    shares: [busiest_share],
    counts: new Set([builds.length, busiest.length]),
  };
}

/** "A", "A and B", "A, B and C" */
function list(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
