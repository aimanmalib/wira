import { supplyText } from "@wira/core";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { TokenRow } from "../components/atlas-table";
import { atlas, rows } from "../lib/atlas";
import { supplies } from "../lib/supply";
import { t } from "../lib/text";

const custom = rows(atlas, atlas.sample.custom);
const drawn = (contracts: typeof custom) => contracts.map((record) => ({ record, html: renderToStaticMarkup(createElement(TokenRow, { record })) }));

describe("a row of the atlas", () => {
  it("shows the supply of atlas/supply.json and its own ledger", () => {
    for (const { record, html } of drawn(custom)) {
      const saved = supplies.tokens.find(({ contract }) => contract === record.contract)!;
      const supply = supplyText(saved);
      const ledger = String(saved.ledger);
      expect(html).toContain(supply === null ? t("supply.none", { ledger }) : t("supply.reading", { supply, ledger }));
      expect(html.includes("data-supply")).toBe(supply !== null);
      if (supply !== null) expect(html).toContain(`data-supply="${supply}"`);
    }
  });

  it("names the project of the public directory, or says that there is none", () => {
    for (const { record, html } of drawn(custom)) {
      expect(html.includes(t("supply.noLabel"))).toBe(record.label === null);
      if (record.label) expect(html).toContain(record.label.project);
    }
  });

  it("says neither for a Stellar Asset Contract, which was not asked", () => {
    for (const { html } of drawn(rows(atlas, atlas.sample.sac))) {
      expect(html).not.toContain(t("supply.noLabel"));
      expect(html).not.toContain("data-supply");
    }
  });
});
