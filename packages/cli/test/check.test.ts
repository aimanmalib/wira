import { describe as group, expect, it } from "vitest";
import { VERDICT_LABELS, printable } from "@wira/core";
import { namedResults, readVerdicts } from "../src/check.js";
import { wira } from "./wira.js";

const CONTRACT = "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN";
const ACCOUNT = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";

group("wira check", () => {
  it.each([
    [[], "Expected one token contract"],
    [[ACCOUNT], "starts with C"],
    [["CABC"], "Not a valid"],
    [[CONTRACT, "--network", "toString"], "Unknown network"],
    [[CONTRACT, "--rpc", "http://localhost"], "https"],
    [[CONTRACT, "--offline"], "does not take --offline"],
    [[CONTRACT, "--recipient", "CABC"], "Not a valid"],
    [[CONTRACT, "--what"], "--what"],
    [[CONTRACT, "--fail-on", "rejects,reject"], 'Unknown verdict "reject"'],
    [[CONTRACT, "--fail-on", "toString"], "Unknown verdict"],
    [[CONTRACT, "--fail-on", ""], "Unknown verdict"],
  ])("exits 2 on wrong input: %j", (args, message) => {
    const { status, stderr, stdout } = wira("check", ...args);
    expect({ status, stdout }).toEqual({ status: 2, stdout: "" });
    expect(stderr).toContain(message);
  });

  it("exits 3 and suggests --rpc when no endpoint answers", () => {
    const { status, stderr } = wira("check", CONTRACT, "--rpc", "https://127.0.0.1:1");
    expect(status).toBe(3);
    expect(stderr).toContain("--rpc <url>");
  });

  it("names the results that --fail-on lists, for both kinds of address", () => {
    const record = { verdict: { w: "drops_id", m: "rejects" } } as const;
    expect(namedResults(record, readVerdicts("rejects, rejects_static"))).toEqual(["M rejects"]);
    expect(namedResults(record, readVerdicts("drops_id,rejects"))).toEqual(["W drops_id", "M rejects"]);
    expect(namedResults(record, readVerdicts("tags_id"))).toEqual([]);
    expect(namedResults(record, readVerdicts(undefined))).toEqual([]);
    for (const list of ["toString", "rejects,", ""]) expect(() => readVerdicts(list)).toThrow("Unknown verdict");
    expect(readVerdicts(Object.keys(VERDICT_LABELS).join())).toEqual(Object.keys(VERDICT_LABELS));
  });

  it("does not let a token name control the terminal", () => {
    expect(printable("A\u001b[2J\u009bB\u202eC")).toBe("A\uFFFD[2J\uFFFDB\uFFFDC");
  });
});
