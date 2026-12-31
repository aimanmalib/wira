import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { repoPath } from "../src/files.js";
import { nameNote } from "../src/check-wasm.js";
import { wira } from "./wira.js";

const BUILDS = repoPath("fixtures/own-wasm");
const BEFORE = `${BUILDS}/sample_legacy_token.wasm`;
const AFTER = `${BUILDS}/sample_muxed_token.wasm`;
const CONTRACT = "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN";
const ACCOUNT = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";

describe("wira check --wasm", () => {
  it.each([
    ["exits 1 for the token that refuses the address", BEFORE, 1, "Rejects (spec only)", "address, address, i128", "parameter  to: Varial 5.55.0 offers no customer number. It looks for the name to_muxed."],
    ["exits 0 for the token that takes it", AFTER, 0, "Accepts by spec, id not confirmed", "address, muxed_address, i128", "parameter  to_muxed: Varial 5.55.0 finds the name it looks for, so it offers a customer number."],
  ])("%s, without a network", (_, file, exit, verdict, params, parameter) => {
    const { status, stdout, stderr } = wira("check", "--wasm", file);
    expect({ status, stderr }).toEqual({ status: exit, stderr: "" });
    expect(stdout).toContain(`W address  ${verdict}\nM address  ${verdict}\n`);
    expect(stdout).toContain(`transfer(${params})`);
    expect(stdout).toContain(`${parameter}\n`);
    expect(stdout).toContain("The contract was not run.");
  });

  it("takes the name that the wallet looks for from the settings", () => {
    const wallet = { name: "Purse", version: "1", parameter: "payee" };
    expect(nameNote("payee", wallet)).toBe("Purse 1 finds the name it looks for, so it offers a customer number.");
    expect(nameNote("to_muxed", wallet)).toBe("Purse 1 offers no customer number. It looks for the name payee.");
  });

  it("prints JSON with the hash that SHA256SUMS lists", () => {
    const { status, stdout } = wira("check", "--wasm", BEFORE, "--json");
    const report = JSON.parse(stdout) as { wasm_hash: string };
    expect(status).toBe(1);
    expect(report).toMatchObject({ verdict: "rejects_static", basis: "spec", parameter: "to", static: { to_type: "address" } });
    expect(readFileSync(`${BUILDS}/SHA256SUMS`, "utf8")).toContain(`${report.wasm_hash}  sample_legacy_token.wasm`);
  });

  it.each([
    [["--wasm", `${BUILDS}/SHA256SUMS`], "SHA256SUMS: Not a contract build"],
    [["--wasm", `${BUILDS}/omnibus_demo.wasm`], "no transfer with a destination"],
    [["--wasm", `${BUILDS}/missing.wasm`], "Cannot read the file"],
    [["--wasm", BUILDS], "Cannot read the file"],
    [["--wasm", ""], "Cannot read the file"],
    [["--wasm"], "--wasm"],
    [[CONTRACT, "--wasm", AFTER], "not both"],
    [["--wasm", AFTER, "--network", "testnet"], "does not take --network"],
    [["--wasm", AFTER, "--holder", ACCOUNT], "does not take --holder"],
    [["--wasm", AFTER, "--recipient", ACCOUNT], "does not take --recipient"],
    [["--wasm", AFTER, "--rpc", "https://127.0.0.1:1"], "does not take --rpc"],
    [["--wasm", AFTER, "--save", "x.json"], "does not take --save"],
    [["--wasm", AFTER, "--fail-on", "drops_id"], "does not take --fail-on"],
  ])("exits 2 on wrong input: %j", (args, message) => {
    const { status, stdout, stderr } = wira("check", ...args);
    expect({ status, stdout }).toEqual({ status: 2, stdout: "" });
    expect(stderr).toContain(message);
  });
});
