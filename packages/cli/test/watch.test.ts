import { spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk/base";
import type { WatchedPayment } from "@wira/core/watch";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openWatchFolder } from "../src/watch-files.js";
import deployment from "../../../deployments/testnet.json" with { type: "json" };

const payment = (event: string, ledger: number): WatchedPayment =>
  ({ event, ledger, tx: "t", id: "1", token: "T", amount: "5", via: "transfer", listed: true });

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "wira-watch-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe("the folder", () => {
  it("keeps the ledger and the state for the next process", () => {
    const first = openWatchFolder(folder);
    expect(first.state()).toBeNull();
    first.append([payment("a", 1), payment("b", 2)]);
    first.append([payment("c", 3)]);
    const state = { list: { receiver: "R", tokens: ["T"], customers: ["1"] }, cursor: "9-0", owed: [] };
    first.save(state);
    first.close();
    const second = openWatchFolder(folder);
    expect(second.state()).toEqual(state);
    expect(second.payments().map(({ event }) => event)).toEqual(["a", "b", "c"]);
    expect(second.eventsFrom(2)).toEqual(new Set(["b", "c"]));
  });

  it("drops a line that was cut, so the next one starts on its own", () => {
    const first = openWatchFolder(folder);
    first.append([payment("a", 1)]);
    first.close();
    appendFileSync(join(folder, "payments.jsonl"), '{"event":"b","led');
    const second = openWatchFolder(folder);
    second.append([payment("b", 2)]);
    expect(second.payments().map(({ event }) => event)).toEqual(["a", "b"]);
  });

  it("is refused to a second process, and free again after the first was killed", () => {
    // The parent of this process runs, and is not this process.
    writeFileSync(join(folder, "lock"), String(process.ppid));
    expect(() => openWatchFolder(folder)).toThrow(`Process ${process.ppid} uses this folder`);
    const gone = spawnSync(process.execPath, ["-e", ""]).pid;
    writeFileSync(join(folder, "lock"), String(gone));
    openWatchFolder(folder);
    expect(readFileSync(join(folder, "lock"), "utf8")).toBe(String(process.pid));
  });
});

describe("wira watch", () => {
  const main = fileURLToPath(new URL("../dist/main.js", import.meta.url));
  const run = (secret: string | undefined, ...args: string[]) => {
    const { WIRA_SWEEPER_SECRET: _, ...env } = process.env;
    return spawnSync(process.execPath, [main, "watch", ...args], {
      encoding: "utf8",
      env: { ...env, ...(secret !== undefined && { WIRA_SWEEPER_SECRET: secret }) },
    });
  };
  const listFile = (change: object = {}) => {
    const file = join(folder, "list.json");
    const list = { receiver: deployment.receiver.contract, tokens: [deployment.sample_token.contract], customers: ["1042"], ...change };
    writeFileSync(file, JSON.stringify(list));
    return file;
  };

  it("needs a file and a folder", () => {
    expect(run(undefined, "list.json")).toMatchObject({ status: 2, stderr: expect.stringContaining("--out <directory>") });
    expect(run(undefined, "--out", folder).status).toBe(2);
    expect(run(undefined, "list.json", "--out", folder, "--ledger", "x").stderr).toContain("positive integer");
  });

  it("names the mistake in the list", () => {
    const { status, stderr } = run(undefined, listFile({ customers: [1042] }), "--out", folder);
    expect({ status, stderr }).toEqual({ status: 2, stderr: 'Write each customer number in quotes, such as "1042"\n' });
  });

  it("needs a key from the environment, and never prints a wrong one", () => {
    expect(run(undefined, listFile(), "--out", folder)).toMatchObject({ status: 2, stderr: expect.stringContaining("Set WIRA_SWEEPER_SECRET") });
    const wrong = run("not-a-real-value", listFile(), "--out", folder);
    expect(wrong).toMatchObject({ status: 2, stderr: "WIRA_SWEEPER_SECRET is not a secret key\n" });
  });

  it("says when no endpoint answers, and frees the folder", () => {
    const key = Keypair.random().secret();
    const { status, stderr, stdout } = run(key, listFile(), "--out", folder, "--rpc", "https://127.0.0.1:9");
    expect(status).toBe(3);
    expect(stdout + stderr).not.toContain(key);
    expect(() => readFileSync(join(folder, "lock"))).toThrow("ENOENT");
  });
});
