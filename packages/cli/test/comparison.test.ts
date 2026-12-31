import { readFileSync } from "node:fs";
import { recordFromEvidence, type SavedMeasurement } from "@wira/core";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { withContract, type Deployment } from "../../../scripts/testnet/files.js";
import { loadComparison } from "../src/atlas-files.js";
import { comparisonTable, placeComparison } from "../src/comparison.js";
import { repoPath } from "../src/files.js";
import { EXAMPLES } from "../src/worked-examples.js";

const { before, after } = loadComparison();
const page = readFileSync(repoPath(EXAMPLES), "utf8");
const PAIRS = ["contract_dest", "account_dest"] as const;

function edited(saved: SavedMeasurement, edit: (evidence: SavedMeasurement["evidence"]) => void): SavedMeasurement {
  const evidence = structuredClone(saved.evidence);
  edit(evidence);
  return { evidence, record: recordFromEvidence(evidence) };
}

describe("the sample tokens before and after the change", () => {
  it("are the deployed ones, measured on testnet from one payer", () => {
    expect(before.record).toMatchObject({ contract: deployment.sample_token.contract, wasm_hash: deployment.sample_token.wasm_hash });
    expect(after.record).toMatchObject({ contract: deployment.sample_muxed_token.contract, wasm_hash: deployment.sample_muxed_token.wasm_hash });
    for (const { evidence } of [before, after]) expect(evidence).toMatchObject({ network: "testnet", holder: before.evidence.holder });
  });

  it("refuse both kinds of id, then name both, by simulation", () => {
    const basis = { w: "simulation", m: "simulation" };
    expect(before.record).toMatchObject({ verdict: { w: "rejects", m: "rejects" }, basis });
    expect(after.record).toMatchObject({ verdict: { w: "tags_id", m: "tags_id" }, basis });
  });

  it("leave the same event after a payment without an id", () => {
    for (const pair of PAIRS) {
      expect(before.record.dynamic[pair]!.control).toMatchObject({ ok: true, event_data: { i128: "1" } });
      expect(after.record.dynamic[pair]!.control).toEqual(before.record.dynamic[pair]!.control);
    }
  });
});

describe("the table before and after the change", () => {
  it("is what the saved measurements give", () => {
    expect(placeComparison(page, comparisonTable({ before, after }))).toBe(page);
  });

  it("changes when an answer or a ledger in the evidence changes", () => {
    const other = edited(before, (evidence) => {
      evidence.ledger = 7;
      evidence.account_dest!.muxed.response = { error: "HostError: Error(Auth, InvalidAction)" };
    });
    const table = comparisonTable({ before: other, after });
    expect(table).toContain(`| Ledger | 7 | ${after.record.ledger} |`);
    expect(table).toContain("| The same account with an id | Fails: `Error(Auth, InvalidAction)` | Works. ");
  });

  it("is refused when a payment was not simulated", () => {
    const other = edited(after, (evidence) => (evidence.contract_dest = null));
    expect(() => comparisonTable({ before, after: other })).toThrow("contract_dest was not simulated");
  });
});

describe("replacing one deployed contract", () => {
  const current = deployment as Deployment;
  const fresh = { ...current.router, contract: "new" };

  it("keeps the other addresses, and the demo when the demo does not use it", () => {
    const { comparison: _, ...rest } = current;
    expect(withContract(current, current.deployer, "sample_muxed_token", fresh)).toEqual({ ...rest, sample_muxed_token: fresh });
  });

  it("a new factory drops only the run through deposit addresses", () => {
    const { deposit_demo: _, ...rest } = current;
    const factory = { ...current.deposit_factory, contract: "new" };
    expect(withContract(current, current.deployer, "deposit_factory", factory)).toEqual({ ...rest, deposit_factory: factory });
  });

  it("drops a recorded run that used the old contract", () => {
    const next = withContract(current, current.deployer, "receiver", fresh);
    expect(next).toMatchObject({ receiver: fresh, router: current.router });
    expect(next).not.toHaveProperty("demo");
    expect(next).not.toHaveProperty("comparison");
    expect(next).not.toHaveProperty("deposit_demo");
  });

  it("is refused for another deployer, because the file names only one", () => {
    expect(() => withContract(current, "G-other", "router", fresh)).toThrow("were deployed by");
  });
});
