import type { PassedOver as Contract, Route, TokenRecord } from "@wira/core";
import type { Verdict } from "@wira/core/classify";
import { printable } from "@wira/core/printable";
import { shortAddress } from "@/lib/address";
import { explorerUrl } from "@/lib/site";
import { supplyOf } from "@/lib/supply";
import { t } from "@/lib/text";
import { displaySymbol, tokenPath } from "@/lib/token-name";
import { Evidence } from "./evidence";
import { SupplyFacts } from "./supply-facts";
import { ITEM, TableFrame } from "./table-frame";
import { VerdictLabel } from "./verdict";

export const ROW =
  "relative grid cursor-pointer grid-cols-2 gap-x-4 gap-y-1.5 px-4 py-3 text-note hover:bg-page md:atlas-columns md:items-center md:gap-x-8 md:px-5 md:py-3";

/** Rows open without JavaScript. On a phone each row stacks and names its own columns. */
export function AtlasTable({ records, label }: { records: TokenRecord[]; label: string }) {
  return (
    <TableFrame first={t("atlas.token")} label={label}>
      {records.map((record) => <li key={record.contract} className={ITEM} data-contract={record.contract}><TokenRow record={record} /></li>)}
    </TableFrame>
  );
}

/** The content of one row, without its list item. `way` is left out for the tokens that the test did not cover. */
export function TokenRow({ record, way = null }: { record: TokenRecord; way?: Route | null }) {
  const { contract, symbol, kind, label, activity, verdict, basis } = record;
  const supply = supplyOf(contract)?.text;
  return (
    <details className="group">
      <summary className={way ? `${ROW} lg:atlas-columns-way` : ROW}>
        <span className="min-w-0 max-md:col-span-2">
          <span className="block text-body font-bold wrap-anywhere max-md:pr-40">{displaySymbol(symbol)}</span>
          <span className="mr-3 block text-small text-muted max-md:inline">
            <code>{shortAddress(contract)}</code> {label?.project ?? (kind === "custom" && t("supply.noLabel"))}
          </span>
          {supply && <span className="tabular block text-small wrap-anywhere text-muted max-md:inline" data-supply={supply}>{t("supply.row", { supply })}</span>}
        </span>
        <span className="tabular max-md:absolute max-md:top-3 max-md:right-12 md:text-right">
          <Column name={t("atlas.transfers")} />
          {(activity?.transfers ?? 0).toLocaleString("en-US")}
        </span>
        <span>
          <Column name={t("atlas.w")} stacked />
          <VerdictLabel verdict={verdict.w} basis={basis.w} />
        </span>
        <span>
          <Column name={t("atlas.m")} stacked />
          <VerdictLabel verdict={verdict.m} basis={basis.m} />
        </span>
        {way && (
          <span className="max-lg:col-span-full md:max-lg:order-2" data-way={way}>
            <span className="mr-2 text-small text-muted max-md:mb-0.5 max-md:block lg:sr-only">{t("way.column")}</span>
            <b>{t(`way.${way}`)}</b>
          </span>
        )}
        <Chevron />
      </summary>
      <div className="border-t border-rule px-4 py-5 md:px-5 md:py-6">
        <Evidence record={record}><SupplyFacts record={record} /></Evidence>
        <a href={tokenPath(contract)} className="mt-3 inline-flex min-h-touch items-center text-note font-bold underline">
          {t("atlas.page", { symbol: displaySymbol(symbol) })}
        </a>
      </div>
    </details>
  );
}

/** Turns when the row, a `group`, is open. */
export function Chevron() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4 fill-none stroke-ink stroke-2 transition-transform group-open:rotate-180 md:order-1 motion-reduce:transition-none max-md:absolute max-md:top-4 max-md:right-4"
    >
      <path d="m3 6 5 5 5-5" />
    </svg>
  );
}

export function Column({ name, stacked = false }: { name: string; stacked?: boolean }) {
  return <span className={`mr-2 text-small text-muted md:sr-only ${stacked ? "max-md:mb-0.5 max-md:block" : ""}`}>{name}</span>;
}

/** What moved in the same ledgers and is not a row, with the declaration that is the reason. */
export function PassedOver({ contracts }: { contracts: Contract[] }) {
  if (contracts.length === 0) return null;
  return (
    <div className="mt-4 max-w-measure text-note text-muted" data-testid="passed-over">
      <p>{t("atlas.passedOver", { count: contracts.length })}</p>
      <ul className="mt-2 grid gap-2">
        {contracts.map(({ contract, transfers, transfer_params: params }) => (
          <li key={contract} className="wrap-anywhere">
            <a href={explorerUrl("public", "contract", contract)} className="underline"><code>{shortAddress(contract)}</code></a>{" "}
            {t("atlas.passedOverRow", {
              params: params === null ? t("atlas.passedOverNone") : `transfer(${params.map(printable).join(", ")})`,
              transfers,
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

const LEGEND: Verdict[] = ["tags_id", "drops_id", "rejects", "rejects_static"];

export function Legend() {
  return (
    <section aria-labelledby="legend" className="mt-8">
      <h3 id="legend" className="text-body">{t("atlas.legend")}</h3>
      <dl className="mt-3 grid gap-x-10 gap-y-4 text-note md:grid-cols-2">
        {LEGEND.map((verdict) => (
          <div key={verdict}>
            <dt><VerdictLabel verdict={verdict} /></dt>
            <dd className="mt-1 pl-8 text-muted">{t(`meaning.${verdict}`)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
