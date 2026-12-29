import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readVerdicts } from "../src/check.js";
import { repoPath } from "../src/files.js";

const ACTION = ".github/actions/wira-check";
const CONTRACT = "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN";
const definition = readFileSync(repoPath(`${ACTION}/action.yml`), "utf8");

/** A checkout of the repository with a stand-in for `./wira`, which writes down its arguments and answers as told. */
let checkout: string;
beforeEach(() => {
  checkout = mkdtempSync(join(tmpdir(), "wira-action-"));
  mkdirSync(join(checkout, ACTION), { recursive: true });
  copyFileSync(repoPath(`${ACTION}/run.sh`), join(checkout, ACTION, "run.sh"));
  mkdirSync(join(checkout, "packages/cli/dist"), { recursive: true });
  writeFileSync(join(checkout, "packages/cli/dist/main.js"), "");
});
afterEach(() => rmSync(checkout, { recursive: true, force: true }));

function run(answer: { code: number; report: string; verdict?: { w: string; m: string } }, inputs: Record<string, string> = {}) {
  const tool = `#!${process.execPath}
const { writeFileSync } = require("node:fs");
const answer = ${JSON.stringify(answer)};
writeFileSync(${JSON.stringify(join(checkout, "arguments"))}, JSON.stringify(process.argv.slice(2)));
const save = process.argv.find((argument) => argument.startsWith("--save=")).slice(7);
if (answer.verdict) writeFileSync(save, JSON.stringify({ record: { verdict: answer.verdict } }));
console.log(answer.report);
process.exitCode = answer.code;
`;
  writeFileSync(join(checkout, "wira"), tool);
  chmodSync(join(checkout, "wira"), 0o755);
  const [output, summary] = [join(checkout, "output"), join(checkout, "summary")];
  const { status, stdout } = spawnSync("bash", [join(checkout, ACTION, "run.sh")], {
    encoding: "utf8",
    env: {
      PATH: `${dirname(process.execPath)}:${process.env.PATH}`,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
      WIRA_TOKEN: CONTRACT,
      WIRA_NETWORK: "mainnet",
      WIRA_FAIL_ON: "rejects",
      ...inputs,
    },
  });
  const text = (file: string) => (existsSync(file) ? readFileSync(file, "utf8") : "");
  const given = (JSON.parse(text(join(checkout, "arguments"))) as string[]).filter((argument) => !argument.startsWith("--save="));
  return { status, stdout, output: text(output), summary: text(summary), given };
}

describe("the wira-check action", () => {
  const refused = { w: "rejects", m: "rejects" };

  it("passes when no result is named, and gives the verdicts to the next step", () => {
    const { status, output, summary, stdout, given } = run({ code: 0, report: "XAUM", verdict: { w: "tags_id", m: "drops_id" } });
    expect({ status, output }).toEqual({ status: 0, output: "w=tags_id\nm=drops_id\n" });
    expect(summary).toContain("XAUM");
    expect(stdout).not.toContain("::error");
    expect(given).toEqual(["check", "--network=mainnet", "--fail-on=rejects", "--", CONTRACT]);
  });

  it("fails with 1 on a named result, with the verdicts", () => {
    const { status, output, stdout } = run({ code: 1, report: "SolvBTC", verdict: refused });
    expect({ status, output }).toEqual({ status: 1, output: "w=rejects\nm=rejects\n" });
    expect(stdout).toContain("::error title=Wira::The token has a result named in fail-on");
  });

  it("does not call a crash a result", () => {
    const { status, output, stdout } = run({ code: 1, report: "TypeError" });
    expect({ status, output }).toEqual({ status: 1, output: "" });
    expect(stdout).toContain("::error title=Wira::The check stopped");
  });

  it("fails with 2 on wrong input", () => {
    const { status, output, stdout } = run({ code: 2, report: "Not a valid address" });
    expect({ status, output }).toEqual({ status: 2, output: "" });
    expect(stdout).toContain("::error title=Wira::The input is wrong");
  });

  it("leaves a notice and passes when no endpoint answers", () => {
    const { status, output, stdout } = run({ code: 3, report: "No endpoint" });
    expect({ status, output }).toEqual({ status: 0, output: "" });
    expect(stdout).toContain("::notice title=Wira::");
    expect(stdout).not.toContain("::error");
  });

  it("only reports with fail-on: none, and passes no input on as an option", () => {
    const { given } = run({ code: 0, report: "", verdict: refused }, { WIRA_FAIL_ON: "none", WIRA_TOKEN: "--json" });
    expect(given).toEqual(["check", "--network=mainnet", "--", "--json"]);
  });

  it("does not let a token name give commands to the runner or end the code block", () => {
    const { stdout, summary } = run({ code: 0, report: "::error::x\n```\n# x", verdict: refused });
    const [, marker, printed] = /^::stop-commands::([0-9a-f-]{36})\n([\s\S]*?)\n::\1::$/m.exec(stdout)!;
    expect(marker).toBeTruthy();
    expect(printed).toContain("::error::x");
    expect(summary.match(/```/g)).toHaveLength(2);
  });
});

describe("the definition of the action", () => {
  const inputs = [...definition.split("outputs:")[0]!.matchAll(/^ {2}([\w-]+):$/gm)].map(([, name]) => name);

  it("has defaults the tool knows", () => {
    expect(inputs).toEqual(["token", "network", "fail-on"]);
    const standard = /fail-on:[\s\S]*?default: (.+)/.exec(definition)![1];
    expect(readVerdicts(standard)).toEqual(["rejects", "rejects_static", "drops_id"]);
  });

  it.each(["README.md", "docs/api.md"])("has every input that the example in %s gives", (file) => {
    const [, tag, given] = /wira\/\.github\/actions\/wira-check@(\S+)\n {2}with:\n((?: {4}.+\n)+)/.exec(readFileSync(repoPath(file), "utf8"))!;
    expect(tag).toMatch(/^v\d+\.\d+\.\d+$/);
    const names = [...given!.matchAll(/^ {4}([\w-]+):/gm)].map(([, name]) => name);
    expect(names).toContain("token");
    expect(inputs).toEqual(expect.arrayContaining(names));
  });
});
