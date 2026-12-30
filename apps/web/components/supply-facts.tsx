import type { TokenRecord } from "@wira/core";
import { supplyOf } from "@/lib/supply";
import { t } from "@/lib/text";
import { Fact } from "./evidence";

/** What is known about a custom token besides its payments. The supply has a ledger of its own. */
export function SupplyFacts({ record: { contract, kind, label } }: { record: TokenRecord }) {
  const supply = supplyOf(contract);
  return (
    <>
      {label === null && kind === "custom" && <Fact name={t("supply.directory")}>{t("supply.noLabelNote")}</Fact>}
      {supply && (
        <Fact name={t("supply.name")}>
          <span className="tabular wrap-anywhere">
            {supply.text === null
              ? t("supply.none", { ledger: String(supply.ledger) })
              : t("supply.reading", { supply: supply.text, ledger: String(supply.ledger) })}
          </span>
        </Fact>
      )}
    </>
  );
}
