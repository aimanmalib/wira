import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { loadExchanges } from "../src/demand.js";
import { FILM_TEXTS, filmSentences, missingFromFilm } from "../src/film-text.js";
import { repoPath } from "../src/files.js";
import { loadRoutes } from "../src/routes-files.js";

const sentences = filmSentences(loadAtlas(), loadRoutes().routes, loadExchanges());
const read = (file: string) => readFileSync(repoPath(file), "utf8");
const changed = (text: string, sentence: string) => {
  // One figure of the sentence, or its last word when it has none, is changed wherever the film says it.
  const other = /\d/.test(sentence) ? sentence.replace(/\d+/, (n) => String(Number(n) + 1)) : sentence.replace(/\w+\.$/, "testnet.");
  const loose = new RegExp(sentence.split(" ").map((word) => word.replace(/[.]/g, "\\.")).join("(?:\\s+(?:\\d+\\r?\\n[\\d:,]+ --> [\\d:,]+\\s+)?)"), "g");
  return text.replace(loose, other);
};

describe("the words of the film", () => {
  it.each(FILM_TEXTS)("are those that the saved figures give: %s", (file) => {
    expect(missingFromFilm(read(file), sentences)).toEqual([]);
  });

  it.each(FILM_TEXTS.flatMap((file) => sentences.map((sentence) => [file, sentence] as const)))("are found when they change: %s, %s", (file, sentence) => {
    const text = changed(read(file), sentence);
    expect(text).not.toBe(read(file));
    expect(missingFromFilm(text, sentences)).toContain(sentence);
  });

  it("are read across captions, and a longer number is not taken for a shorter one", () => {
    expect(missingFromFilm("1\n00:00:01,000 --> 00:00:02,000\n5 keep\n\n2\n00:00:02,000 --> 00:00:03,000\nthe number.\n", ["5 keep the number."])).toEqual([]);
    expect(missingFromFilm("15 keep the number.", ["5 keep the number."])).toEqual(["5 keep the number."]);
  });
});
