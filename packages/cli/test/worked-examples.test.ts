import { readFileSync } from "node:fs";
import type { SavedMeasurement } from "@wira/core";
import { recordFromEvidence } from "@wira/core";
import { describe, expect, it } from "vitest";
import { loadExampleEvidence } from "../src/atlas-files.js";
import { repoPath } from "../src/files.js";
import { placeExamples, workedExamples } from "../src/worked-examples.js";

const saved = loadExampleEvidence();
const readme = readFileSync(repoPath("README.md"), "utf8");

/** A copy whose evidence was edited, with the record that follows from it. */
function edited(measurement: SavedMeasurement, edit: (evidence: SavedMeasurement["evidence"]) => void): SavedMeasurement {
  const evidence = structuredClone(measurement.evidence);
  edit(evidence);
  return { evidence, record: recordFromEvidence(evidence) };
}
const refused = saved.find(({ record }) => record.verdict.w === "rejects")!;

describe("worked examples", () => {
  it("show each of the three simulated verdicts once", () => {
    expect(saved.map(({ record }) => record.verdict.w).sort()).toEqual(["drops_id", "rejects", "tags_id"]);
  });

  it("are in the README as the evidence gives them", () => {
    expect(placeExamples(readme, workedExamples(saved))).toBe(readme);
  });

  it("carry the declared type, the error, the ids and the verdicts of the record", () => {
    for (const { evidence, record } of saved) {
      const text = workedExamples([{ evidence, record }]);
      const { contract_dest, account_dest } = record.dynamic;
      expect(text).toContain(`Ledger ${record.ledger}, `);
      expect(text).toContain(`: ${record.static!.to_type}, amount: i128)`);
      expect(text).toContain(`W \`${record.verdict.w}\`, M \`${record.verdict.m}\``);
      expect(text).toContain(record.reproduce);
      const named = [contract_dest, account_dest].filter((pair) => JSON.stringify(pair!.muxed.event_data)?.includes(evidence.probe.id));
      expect(text.split(`to_muxed_id: ${evidence.probe.id}\`, which names the id`)).toHaveLength(named.length + 1);
      for (const pair of [contract_dest!, account_dest!]) if (!pair.muxed.ok) expect(text).toContain(`Fails: \`${pair.muxed.error}\``);
    }
  });

  it("change when an answer in the evidence changes", () => {
    const other = edited(refused, (evidence) => (evidence.account_dest!.muxed.response = { error: "HostError: Error(Auth, InvalidAction)" }));
    expect(workedExamples([other])).toContain("| 5. The same account with the id | `MAAZI4TC…L42QWS` | Fails: `Error(Auth, InvalidAction)` |");
  });

  it("do not let text from a contract end its code span or its table cell", () => {
    const other = edited(refused, (evidence) => (evidence.symbol = "A`|<b>"));
    expect(workedExamples([other])).toMatch(/^\*\*`A<b>` refuses/);
  });

  it("refuse a token without a working control, which shows nothing", () => {
    const other = edited(refused, (evidence) => (evidence.contract_dest!.control.response = { error: "HostError: Error(Contract, #1)" }));
    expect(() => workedExamples([other])).toThrow("an example needs a pair");
  });

  it("refuse a token that treats W and M differently, which one title cannot describe", () => {
    const other = edited(refused, (evidence) => (evidence.account_dest!.muxed.response = evidence.account_dest!.control.response));
    expect(() => workedExamples([other])).toThrow("lead to one verdict");
  });

  it("need their heading in the README, and one after it", () => {
    expect(placeExamples("# A\n\n### Worked examples\n\nold\n\n### Next\n", "new")).toMatch(/examples` writes this section\.\n\nnew\n\n### Next\n$/);
    expect(() => placeExamples("# A\n\n### Next\n", "new")).toThrow("heading");
    expect(() => placeExamples("# A\n\n### Worked examples\n", "new")).toThrow("heading");
  });
});
