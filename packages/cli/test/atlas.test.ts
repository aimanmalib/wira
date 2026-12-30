import { readFileSync, readdirSync } from "node:fs";
import {
  computeTotals,
  isMeasurementFile,
  recordFromEvidence,
  type Atlas,
  type AtlasSample,
  type SavedMeasurement,
  type TokenRecord,
} from "@wira/core";
import { describe, expect, it } from "vitest";
import { auditAtlas, loadAtlas, loadSnapshot } from "../src/atlas-files.js";
import { buildsHeadline } from "../src/builds-text.js";
import { coverageGaps, unsupportedClaims } from "../src/claims.js";
import { findings, headline } from "../src/stats.js";
import { compareRecords, paidParticipants, pickRows, pickSample } from "../src/verify.js";
import { repoPath } from "../src/files.js";
import { loadRoutes } from "../src/routes-files.js";
import { routeFacts } from "../src/routes-text.js";
import { loadWallet } from "../src/wallet-files.js";
import { walletFacts } from "../src/wallet-text.js";
import { wira } from "./wira.js";

// An atlas made of the recorded measurements in fixtures/, so that a new scan does not change these tests.
const directory = new URL("../../../fixtures/", import.meta.url);
const measurements = readdirSync(directory).filter(isMeasurementFile)
  .map((file) => JSON.parse(readFileSync(new URL(file, directory), "utf8")) as SavedMeasurement)
  .filter(({ record }) => record.verdict.w !== "not_sep41");

function build(windows_failed = 0): Atlas {
  const tokens: TokenRecord[] = measurements.map(({ evidence }) => ({
    ...recordFromEvidence(evidence),
    activity: { transfers: 7, window_ledgers: 100 },
  }));
  const of = (kind: string) => tokens.filter((token) => token.kind === kind).map(({ contract }) => contract);
  const sample: AtlasSample = { custom: of("custom"), sac: of("sac"), added: [], not_tokens: [], not_deployed: [] };
  const window = { from_ledger: 66000000, to_ledger: 66000100, windows_ok: 9, windows_failed, custom_contracts: sample.custom.length, custom_transfers: 40, small_below: 10 };
  const totals = computeTotals(tokens, sample, window);
  const { probe } = measurements[0]!.evidence;
  return {
    schema: 3, network: "mainnet", generated_at: "2026-12-28T00:00:00.000Z", ledger: Math.max(...tokens.map((t) => t.ledger)),
    rpc_hosts: ["a"], window, probe, sample, totals, tokens,
  };
}

describe("auditAtlas", () => {
  it("accepts an atlas that follows from its evidence", () => {
    expect(auditAtlas(build(), measurements)).toEqual([]);
  });

  it("reports a changed verdict, a changed total and missing evidence", () => {
    const verdict = build();
    verdict.tokens[0]!.verdict.w = "unknown";
    expect(auditAtlas(verdict, measurements).join("\n")).toMatch(/verdict: saved.*\n?.*/);
    const total = build();
    total.totals.w.cannot_be_paid += 1;
    expect(auditAtlas(total, measurements)).toEqual([expect.stringMatching(/^totals: w: /)]);
    expect(auditAtlas(build(), measurements.slice(1)).join("\n")).toContain("no evidence file");
  });
});

describe("unsupportedClaims", () => {
  const atlas = build();
  const { cannot_be_paid: refused } = atlas.totals.w;
  const { custom_tokens: total, share_of_transfers_rejecting: share } = atlas.totals;

  it("accepts the generated texts", () => {
    expect(unsupportedClaims(headline(atlas), atlas)).toEqual([]);
    expect(unsupportedClaims(findings(atlas), atlas)).toEqual([]);
  });

  it("accepts a count in digits, over a line break", () => {
    expect(unsupportedClaims(`${refused} of\nthe ${total} custom tokens refuse.`, atlas)).toEqual([]);
  });

  it.each([
    [`${refused + 1} of the ${total} tokens`],
    [`${refused} of ${total + 1} tokens`],
    [`${refused + 1}/${total} tokens`],
    ["Eleven of twelve tokens"],
    ["Thirteen of nineteen tokens"],
    [`${share + 0.1}% of transfers`],
    [`${share + 1} percent of transfers`],
    [`at ledger ${atlas.ledger + 1}`],
    ["ledger 65,896,059"],
  ])("refuses %s", (text) => {
    expect(unsupportedClaims(text, atlas)).toHaveLength(1);
  });

  const { confirmed_by_simulation: simulated, confirmed_by_spec: declared } = atlas.totals.w;

  it.each([
    [`${simulated} confirmed by simulation, ${declared} by the contract spec alone`],
    [`**${simulated}** confirmed\nby simulation, ${declared} by their contract spec`],
    [`Simulation confirmed ${simulated}. By specification: ${declared}`],
  ])("accepts the split %j", (text) => {
    expect(unsupportedClaims(text, atlas)).toEqual([]);
  });

  it.each([
    [`${simulated + 1} confirmed by simulation`],
    [`**${simulated + 1}** confirmed\nby simulation`],
    ["Eleven were confirmed by simulation"],
    [`${declared + 1} by the contract spec alone`],
    [`${declared + 1} by their contract spec`],
    [`${declared + 1} known only from the specification`],
    [`simulation confirmed ${simulated + 1}`],
    [`by the contract spec: ${declared + 1}`],
  ])("refuses the split %j", (text) => {
    expect(unsupportedClaims(text, atlas)).toHaveLength(1);
  });

  it("does not accept the two halves of the split in each other's place", () => {
    const apart = build();
    for (const totals of [apart.totals.w, apart.totals.m]) Object.assign(totals, { confirmed_by_simulation: 3, confirmed_by_spec: 4 });
    expect(unsupportedClaims("3 confirmed by simulation, 4 by the contract spec alone", apart)).toEqual([]);
    expect(unsupportedClaims("4 confirmed by simulation, 3 by the contract spec alone", apart)).toHaveLength(2);
  });

  it("refuses a claim about every token when a window could not be read", () => {
    const text = "Wira measured every custom token that moved.";
    expect(unsupportedClaims(text, atlas)).toEqual([]);
    expect(unsupportedClaims(text, build(1))).toHaveLength(1);
  });
});

describe("coverageGaps", () => {
  it("is empty when each contract that moved was measured or passed over", () => {
    const atlas = build();
    expect(coverageGaps(atlas)).toEqual([]);
    atlas.window.custom_contracts += 1;
    expect(coverageGaps(atlas)).toEqual(["1 contracts that moved were not measured"]);
    atlas.sample.not_tokens.push({ contract: "NFT", transfers: 1, transfer_params: null });
    expect(coverageGaps(atlas)).toEqual([]);
  });

  it("names windows that could not be read", () => {
    expect(coverageGaps(build(2))).toEqual(["2 windows could not be read"]);
  });
});

describe("the snapshot behind the demo film", () => {
  const { claims } = JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")) as {
    claims: { snapshots: { atlas: string; files: string[] }[] };
  };

  it.each(claims.snapshots)("$atlas has totals that follow from its rows", ({ atlas: path }) => {
    const snapshot = loadSnapshot(repoPath(path));
    const { w, m, share_of_transfers_rejecting: share } = computeTotals(snapshot.tokens, snapshot.sample, snapshot.window);
    expect(snapshot.totals).toMatchObject({ w, m, share_of_transfers_rejecting: share });
  });

  it.each(claims.snapshots.flatMap(({ atlas, files }) => files.map((file) => ({ atlas, file }))))(
    "$file states its figures and no others", ({ atlas: path, file }) => {
      const snapshot = loadSnapshot(repoPath(path));
      const text = readFileSync(repoPath(file), "utf8");
      const pairs = [...walletFacts(loadWallet().compared), ...routeFacts(loadRoutes(loadAtlas()).routes)];
      const problems = () => unsupportedClaims(text, snapshot, undefined, undefined, [], pairs);
      expect(problems()).toEqual([]);
      const { cannot_be_paid: refused, confirmed_by_spec: declared } = snapshot.totals.w;
      snapshot.ledger += 1;
      snapshot.window.to_ledger += 1;
      snapshot.tokens.forEach((token) => (token.ledger += 1000));
      Object.assign(snapshot.totals.w, { cannot_be_paid: refused + 1, confirmed_by_spec: declared + 1 });
      Object.assign(snapshot.totals.m, { cannot_be_paid: refused + 1, confirmed_by_spec: declared + 1 });
      expect(problems()).not.toEqual([]);
    },
  );

  it("counts the tokens that keep the id, drop it and refuse the payment", () => {
    const snapshot = loadSnapshot(repoPath(claims.snapshots[0]!.atlas));
    const { verdicts: { tags_id: keep, drops_id: drop }, cannot_be_paid: refuse } = snapshot.totals.w;
    const problems = (text: string) => unsupportedClaims(text, snapshot);
    expect(problems(`${keep} keep the id. ${drop} drop\nit. ${refuse} refuse the payment.`)).toEqual([]);
    expect(problems(`${keep + 1} keep the id. ${drop + 1} drop it. ${refuse + 1} refuse the payment.`)).toHaveLength(3);
  });
});

describe("findings", () => {
  it("lists what was passed over with its declaration, and leaves the section out when there is nothing", () => {
    const atlas = build();
    expect(findings(atlas)).not.toContain("## Passed over");
    atlas.sample.not_tokens = [
      { contract: "NFT", transfers: 34, transfer_params: ["address", "address", "u32"] },
      { contract: "OTHER", transfers: 1, transfer_params: null },
    ];
    expect(findings(atlas)).toContain("| `NFT` | 34 | address, address, u32 |\n| `OTHER` | 1 | none published |");
  });

  it("says over how many ledgers the tokens moved and how many are small", () => {
    const atlas = build();
    const { small_tokens: small, custom_tokens: total } = atlas.totals;
    expect(small).toBe(total);
    expect(headline(atlas)).toContain(`${total} custom tokens that moved on Stellar mainnet in the last 100 ledgers`);
    expect(findings(atlas)).toContain(`${small} of the ${total} had fewer than 10 transfers`);
    expect(unsupportedClaims(`${small} of ${total} are small`, atlas)).toEqual([]);
  });

  it("does not let a symbol add markup to the page", () => {
    const atlas = build();
    atlas.tokens[0]!.symbol = "A|<b>[x](y)`";
    expect(findings(atlas)).toContain("| A\\|\\<b\\>\\[x\\](y)\\` |");
  });

  it("states W and M apart when they differ", () => {
    const atlas = build();
    expect(headline(atlas)).toContain("muxed address (M or W)");
    atlas.totals.m.cannot_be_paid += 1;
    expect(headline(atlas)).toContain("to a W address");
  });
});

describe("builds", () => {
  const CODE = "ab".repeat(32);
  /** Two tokens that refuse and share their code, beside the others. */
  function shared(): Atlas {
    const atlas = build();
    const refusing = atlas.tokens.filter(({ kind, verdict }) => kind === "custom" && verdict.w.startsWith("rejects"));
    const [first] = refusing;
    const twin = { ...structuredClone(first!), contract: "TWIN", symbol: "T|win", label: null };
    Object.assign(first!, { wasm_hash: CODE, symbol: "One", label: { project: "Maker", url: "", source: "" } });
    atlas.tokens.push({ ...twin, wasm_hash: CODE });
    atlas.sample.custom.push("TWIN");
    atlas.window.custom_transfers = 1000;
    atlas.totals = computeTotals(atlas.tokens, atlas.sample, atlas.window);
    return atlas;
  }

  it("names the tokens and the labelled project, and escapes a symbol only for the page", () => {
    expect(buildsHeadline(shared())).toContain("One and T|win (Maker)");
    expect(findings(shared())).toContain("| `abababab…` | 2: One, T\\|win | Maker, 1 unlabelled | 14 | 1.4 |");
  });

  it("says so when the same code gave different verdicts", () => {
    const atlas = shared();
    expect(buildsHeadline(atlas)).not.toContain("different verdicts");
    atlas.tokens.at(-1)!.verdict = { w: "tags_id", m: "tags_id" };
    expect(buildsHeadline(atlas)).toContain("The same code gave different verdicts for these tokens: One and T|win.");
  });

  it("supports its own figures and refuses others", () => {
    const atlas = shared();
    const text = buildsHeadline(atlas);
    const count = Number(/on (\d+) builds/.exec(text)![1]);
    expect(unsupportedClaims(text, atlas)).toEqual([]);
    expect(unsupportedClaims(`${count + 1} builds`, atlas)).toHaveLength(1);
    expect(unsupportedClaims("The nineteen busiest builds", atlas)).toHaveLength(1);
    expect(unsupportedClaims(text.replace(/[\d.]+%/, "77.7%"), atlas)).toHaveLength(1);
  });

  it("are printed as data with every token once", () => {
    const { status, stdout } = wira("stats", "--json");
    const { builds, totals } = JSON.parse(stdout) as { builds: { tokens: unknown[] }[]; totals: { custom_tokens: number } };
    expect(status).toBe(0);
    expect(builds.flatMap(({ tokens }) => tokens)).toHaveLength(totals.custom_tokens);
    expect(wira("stats", "--json", "--markdown").status).toBe(2);
  });
});

describe("live verification", () => {
  it("takes named rows in the order given and refuses a contract outside the atlas", () => {
    const rows = [{ contract: "A" }, { contract: "B" }, { contract: "C" }];
    expect(pickRows(rows, ["C", "A", "C"])).toEqual([{ contract: "C" }, { contract: "A" }]);
    expect(() => pickRows(rows, ["A", "D"])).toThrow('"D" is not in the atlas');
  });

  it("draws distinct rows and at most all of them", () => {
    expect(new Set(pickSample([1, 2, 3, 4], "3")).size).toBe(3);
    expect(pickSample([1, 2], "9").sort()).toEqual([1, 2]);
    expect(pickSample([1, 2], undefined)).toEqual([1, 2]);
    for (const size of ["0", "-1", "2.5", "x"]) expect(() => pickSample([1], size)).toThrow("--sample");
  });

  it("reports the worse of W and M", () => {
    const saved = { verdict: { w: "rejects", m: "rejects" } } as const;
    expect(compareRecords(saved, saved)).toBe("same");
    expect(compareRecords(saved, { verdict: { w: "rejects", m: "rejects_static" } })).toBe("consistent");
    expect(compareRecords(saved, { verdict: { w: "rejects_static", m: "tags_id" } })).toBe("different");
  });

  it("refuses options that do not go together", () => {
    expect(wira("verify", "--offline", "--sample", "2").status).toBe(2);
    expect(wira("stats", "--sample", "2").status).toBe(2);
  });
});

describe("paidParticipants", () => {
  it("names the recipients to use again, and leaves out the probe addresses", () => {
    const { tokens, probe } = build();
    const row = structuredClone(tokens.find(({ dynamic }) => dynamic.contract_dest && dynamic.account_dest)!);
    expect(paidParticipants(row, probe)).toEqual([]);
    row.dynamic.account_dest!.to = row.dynamic.holder!;
    expect(paidParticipants(row, probe)).toEqual([row.dynamic.holder]);
  });
});
