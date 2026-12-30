/** Rules about the source files that a type checker cannot see. */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ROUTES } from "@wira/core";
import en from "../messages/en.json" with { type: "json" };
import { recordedDeposit, recordedRun } from "../lib/recorded-run";
import { t } from "../lib/text";

const root = fileURLToPath(new URL("..", import.meta.url));
const GENERATED = "app/tokens.css";
const sources = ["app", "components", "lib"]
  .flatMap((folder) => readdirSync(`${root}/${folder}`, { recursive: true }).map((name) => `${folder}/${name}`))
  .filter((file) => /\.(tsx?|css)$/.test(file) && file !== GENERATED)
  .map((file) => ({ file, text: readFileSync(`${root}/${file}`, "utf8") }));

function findings(pattern: RegExp, files = sources): string[] {
  return files.flatMap(({ file, text }) => [...text.matchAll(pattern)].map(([match]) => `${file}: ${match}`));
}

describe("sources", () => {
  it("reads the files it is meant to check", () => {
    expect(sources.map(({ file }) => file)).toEqual(expect.arrayContaining(["app/globals.css", "app/page.tsx", "lib/text.ts"]));
  });

  it("keeps colours and sizes in the design tokens", () => {
    expect(findings(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|\b(?:rgb|hsl|oklch)a?\(|(?<![\w.-])\d*\.?\d+px\b/gi)).toEqual([]);
  });

  it("has no blur, which stops WebKit when animated", () => {
    expect(findings(/backdrop-(?:filter|blur)|\bblur\b/g)).toEqual([]);
  });

  it("keeps sentences in the message file", () => {
    const components = sources.filter(({ file }) => file.endsWith(".tsx"));
    expect(findings(/>\s*[A-Za-z]+(?: [A-Za-z]+)+[.!?]?\s*</g, components)).toEqual([]);
  });

  it("uses only text that exists", () => {
    const keys = sources.flatMap(({ text }) => [...text.matchAll(/\bt\(\s*"([\w.]+)"/g)].map(([, key]) => key!));
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      const value = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en);
      expect(value, key).toBeTypeOf("string");
    }
  });

  it("has a sentence for each failure of the check", () => {
    const { text } = sources.find(({ file }) => file === "lib/check-handler.ts")!;
    const union = /export type CheckFailure =([^;]+);/.exec(text)![1]!;
    const failures = [...union.matchAll(/"(\w+)"/g)].map(([, name]) => name!);
    expect(failures.length).toBeGreaterThan(5);
    for (const failure of [...failures, "offline"]) expect(t(`failure.${failure}`, { seconds: 1 })).not.toBe("");
  });

  it("has a sentence for each way and each failure of the address question", () => {
    for (const way of [...ROUTES, "not_measured"]) {
      expect(t(`answer.${way}`, { kind: "M" })).not.toBe("");
      expect(t(`api.way.${way}`)).not.toBe("");
    }
    const failures = JSON.parse(readFileSync(`${root}/../../docs/schema/address.schema.json`, "utf8")).$defs.failure.properties.error.enum as string[];
    for (const failure of [...failures, "offline"]) expect(t(`answer.failure.${failure}`)).not.toBe("");
  });

  it("has a text for each step of the runs", () => {
    for (const { step } of recordedRun().steps) expect(t(`run.router.${step}`)).not.toBe("");
    for (const found of recordedDeposit().steps) expect(t(`run.deposit.${found.step}${"round" in found ? found.round : ""}`)).not.toBe("");
  });

  it.each([
    ["public/og.png", 1200, 630],
    ["app/apple-icon.png", 180, 180],
  ])("has %s at the size it is announced with", (file, width, height) => {
    const png = readFileSync(`${root}/${file}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
  });
});
