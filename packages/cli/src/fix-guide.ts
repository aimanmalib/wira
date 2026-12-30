/** The parts of `docs/fix.md` that are not prose: the change itself, and what `wira check` says before and after it, for the build and for the token. */
import { readFileSync } from "node:fs";
import { readWasm, sampleChange, unifiedDiff, type SavedMeasurement } from "@wira/core";
import { loadComparison } from "./atlas-files.js";
import { describeWasm, wasmHash } from "./check-wasm.js";
import { describe } from "./describe.js";
import { repoPath } from "./files.js";

export const FIX_GUIDE = "docs/fix.md";

/** The builds of the two sample tokens, as they were deployed. */
const BUILDS = ["fixtures/own-wasm/sample_legacy_token.wasm", "fixtures/own-wasm/sample_muxed_token.wasm"];

/** The guide with its diff and its reports as the sources, the builds and the saved measurements give them. */
export function placeFix(guide: string): string {
  const { before, after } = loadComparison();
  const change = unifiedDiff(sampleChange((path) => readFileSync(repoPath(path), "utf8")));
  return placeBlocks(placeBlocks(guide, "diff", [change]), "text", [report(before), BUILDS.map(buildReport).join("\n\n"), report(after)]);
}

function report({ record }: SavedMeasurement): string {
  return `$ ${record.reproduce}\n${describe(record)}`;
}

function buildReport(file: string): string {
  const code = readFileSync(repoPath(file));
  return `$ ./wira check --wasm ${file}\n${describeWasm(file, wasmHash(code), readWasm(code))}`;
}

/** Fills the fenced blocks of one language in the order they come. */
export function placeBlocks(markdown: string, language: string, contents: string[]): string {
  const left = [...contents];
  const placed = markdown.replace(new RegExp(`^\`\`\`${language}\\n[\\s\\S]*?^\`\`\`$`, "gm"), (block) => {
    const content = left.shift();
    return content === undefined ? block : `\`\`\`${language}\n${content}\n\`\`\``;
  });
  const blocks = markdown.split("\n").filter((line) => line === `\`\`\`${language}`).length;
  if (blocks !== contents.length) throw new Error(`${blocks} blocks of ${language} for ${contents.length} contents`);
  return placed;
}
