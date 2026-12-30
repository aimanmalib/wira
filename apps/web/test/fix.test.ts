import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { HUNK_NOTES, samples } from "../lib/fix";
import { sampleChange, SAMPLES } from "@wira/core/source-change";
import { t } from "../lib/text";

const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

describe("the page for token teams", () => {
  it("explains each hunk of the change, with the note that belongs to it", () => {
    const added = sampleChange(read).map(({ lines }) => lines.filter(({ kind }) => kind === "added").map(({ text }) => text).join("\n"));
    const marks = { import: "MuxedAddress,", event: "to_muxed_id: u64", signature: "pub fn transfer(", body: "match id" };
    expect(added).toHaveLength(HUNK_NOTES.length);
    HUNK_NOTES.forEach((note, at) => {
      expect(added[at]).toContain(marks[note]);
      expect(t(`fix.hunk.${note}`)).not.toBe("");
    });
  });

  it("shows the deployed samples: the first refuses, the second names the id", () => {
    const [before, after] = samples.map(({ saved }) => saved.record);
    expect(before).toMatchObject({ contract: deployment.sample_token.contract, verdict: { w: "rejects", m: "rejects" } });
    expect(after).toMatchObject({ contract: deployment.sample_muxed_token.contract, verdict: { w: "tags_id", m: "tags_id" } });
  });

  it("names a build that is in the repository", () => {
    const page = read("apps/web/app/fix/page.tsx");
    const [, file] = /AFTER_BUILD = "([^"]+)"/.exec(page) ?? [];
    expect(read("fixtures/own-wasm/SHA256SUMS")).toContain(`${deployment.sample_muxed_token.wasm_hash}  ${file!.split("/").at(-1)}`);
    expect(() => read(file!)).not.toThrow();
  });

  it("reads files that the container build is given", () => {
    const rules = read(".dockerignore").split("\n");
    for (const path of [SAMPLES.before, SAMPLES.after]) {
      expect(rules.indexOf(`!${path}`)).toBeGreaterThan(rules.indexOf("contracts"));
    }
  });
});
