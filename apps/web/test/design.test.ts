import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import tokens from "../design/tokens.json" with { type: "json" };
import site from "../site.config.json" with { type: "json" };
// @ts-expect-error -- a build script without types
import { build } from "../scripts/tokens.mjs";

describe("design tokens", () => {
  it.each(["color", "dark"] as const)("stops the build when text in %s is hard to read", (scheme) => {
    expect(() => build(tokens)).not.toThrow();
    const faint = { ...tokens, [scheme]: { ...tokens[scheme], muted: tokens[scheme].page } };
    expect(() => build(faint)).toThrow(/muted on page has contrast 1\.00/);
  });

  it("stops the build when a colour has no dark value", () => {
    const { id: _, ...dark } = tokens.dark;
    expect(() => build({ ...tokens, dark })).toThrow(/same names/);
  });

  it("gives the device and the button the same dark colours", () => {
    const css: string = build(tokens)["app/tokens.css"];
    const values = (selector: string) => css.split(`${selector} {`)[1]!.split("}")[0]!.split("\n").map((line) => line.trim()).filter(Boolean);
    expect(values(":root[data-theme=dark]")).toEqual(values(":root:not([data-theme=light])"));
    expect(values(":root[data-theme=dark]")).toContain(`--page: ${tokens.dark.page};`);
  });
});

describe("film", () => {
  it("has the preview of the film that the page names", () => {
    for (const type of ["webm", "mp4", "webp"]) {
      expect(existsSync(new URL(`../public/film/${site.film.id}.${type}`, import.meta.url)), type).toBe(true);
    }
  });
});
