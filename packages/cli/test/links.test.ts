import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";
import { repoPath } from "../src/files.js";

const texts = [
  ...readdirSync(repoPath(".")).filter((file) => file.endsWith(".md") && !file.endsWith(".local.md")),
  ...readdirSync(repoPath("docs"), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".md")).map((file) => `docs/${file}`),
];

/** The anchors GitHub gives to the headings of a page. */
function anchors(markdown: string): Set<string> {
  const headings = markdown.replace(/^```[\s\S]*?^```/gm, "").matchAll(/^#+ +(.+)$/gm);
  return new Set([...headings].map(([, heading]) => heading!.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-")));
}

/** Links inside the repository that lead nowhere. */
function deadLinks(file: string, markdown: string): string[] {
  const targets = [...markdown.matchAll(/\]\(([^)\s]+)\)|(?:href|src)="([^"]+)"/g)].map(([, inline, html]) => (inline ?? html)!);
  return targets.filter((target) => !/^[a-z]+:/i.test(target)).filter((target) => {
    const [path, anchor] = target.split("#") as [string, string?];
    const page = path === "" ? file : normalize(join(dirname(file), path));
    if (!existsSync(repoPath(page))) return true;
    if (!anchor || !page.endsWith(".md")) return false;
    return !anchors(page === file ? markdown : readFileSync(repoPath(page), "utf8")).has(anchor);
  });
}

describe("links inside the repository", () => {
  it.each(texts)("lead to a file and a heading that exist: %s", (file) => {
    expect(deadLinks(file, readFileSync(repoPath(file), "utf8"))).toEqual([]);
  });

  it("are reported when the file or the heading is missing", () => {
    const text = "# One\n\n## What runs, where\n[a](#what-runs-where) [b](#two) [c](docs/method.md#verdicts) [d](docs/method.md#no) [e](no.md)";
    expect(deadLinks("README.md", text)).toEqual(["#two", "docs/method.md#no", "no.md"]);
  });
});
