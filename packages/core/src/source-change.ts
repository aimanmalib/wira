/** The difference between two versions of a contract source, without what only renames it. */

export interface DiffLine {
  kind: "same" | "removed" | "added";
  text: string;
}

export interface Hunk {
  /** First line in each file, counted from 1. */
  before: number;
  after: number;
  lines: DiffLine[];
}

const TESTS = "#[cfg(test)]";
const FILE_COMMENT = "//!";

/**
 * Hunks that turn `before` into `after`. The comment that opens each file and the unit tests are left out, and so is every
 * line that differs by `renames` alone.
 */
export function contractChange(before: string, after: string, renames: readonly (readonly [string, string])[], context = 3): Hunk[] {
  const renamed = renames.reduce((source, [from, to]) => source.replaceAll(from, to), before);
  return hunks(compare(contractLines(renamed), contractLines(after)), context);
}

/** The lines of the contract itself. The opening comment keeps its place, so that line numbers stay those of the file. */
function contractLines(source: string): string[] {
  const lines = source.split("\n");
  const tests = lines.indexOf(TESTS);
  const contract = lines.slice(0, tests === -1 ? undefined : tests).map((line) => (line.startsWith(FILE_COMMENT) ? FILE_COMMENT : line));
  while (contract.at(-1) === "") contract.pop();
  return contract;
}

/** Longest common subsequence. The files have about a hundred lines, so the full table is small. */
function compare(before: string[], after: string[]): DiffLine[] {
  const common = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      common[i]![j] = before[i] === after[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  const lines: DiffLine[] = [];
  let [i, j] = [0, 0];
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      lines.push({ kind: "same", text: before[i]! });
      i++;
      j++;
    } else if (i < before.length && (j === after.length || common[i + 1]![j]! >= common[i]![j + 1]!)) {
      lines.push({ kind: "removed", text: before[i++]! });
    } else {
      lines.push({ kind: "added", text: after[j++]! });
    }
  }
  return lines;
}

function hunks(lines: DiffLine[], context: number): Hunk[] {
  const near = lines.map((_, at) => lines.slice(Math.max(0, at - context), at + context + 1).some(({ kind }) => kind !== "same"));
  const found: Hunk[] = [];
  let [before, after] = [1, 1];
  lines.forEach((line, at) => {
    if (near[at]) {
      if (!near[at - 1]) found.push({ before, after, lines: [] });
      found.at(-1)!.lines.push(line);
    }
    if (line.kind !== "added") before++;
    if (line.kind !== "removed") after++;
  });
  return found;
}

const SIGNS = { same: " ", removed: "-", added: "+" };

/** The hunks as `diff -u` prints them. */
export function unifiedDiff(change: Hunk[]): string {
  return change.map(({ before, after, lines }) => {
    const length = (side: DiffLine["kind"]) => lines.filter(({ kind }) => kind === "same" || kind === side).length;
    const text = lines.map((line) => `${SIGNS[line.kind]}${line.text}`.trimEnd());
    return [`@@ -${before},${length("removed")} +${after},${length("added")} @@`, ...text].join("\n");
  }).join("\n");
}

/** The two sample tokens, and what one has to rename to become the other. */
export const SAMPLES = {
  before: "contracts/sample-legacy-token/src/lib.rs",
  after: "contracts/sample-muxed-token/src/lib.rs",
  renames: [
    ["SampleLegacyToken", "SampleMuxedToken"],
    ["Wira sample token (mock)", "Wira sample token, changed (mock)"],
    ['"WMOCK"', '"WMOCKM"'],
  ],
} as const;

/** What the second sample token changes in the first. `read` takes a path in the repository. */
export function sampleChange(read: (path: string) => string): Hunk[] {
  return contractChange(read(SAMPLES.before), read(SAMPLES.after), SAMPLES.renames);
}
