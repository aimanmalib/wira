import type { ReactNode } from "react";
import type { PassedOver as Contract, TokenRecord } from "@wira/core";
import type { Verdict } from "@wira/core/classify";
import { printable } from "@wira/core/printable";
import { shortAddress } from "@/lib/address";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import { Evidence } from "./evidence";
import { VerdictLabel } from "./verdict";

export const ROW =
  "relative grid cursor-pointer grid-cols-2 gap-x-4 gap-y-2.5 px-4 py-4 text-note hover:bg-page md:atlas-columns md:items-center md:gap-x-8 md:px-5 md:py-3";

/** Rows open without JavaScript. On a phone each row stacks and names its own columns. */
export function AtlasTable({ records, label }: { records: TokenRecord[]; label: string }) {
  return (
    <TableFrame first={t("atlas.token")} label={label}>
      {records.map((record) => <Row key={record.contract} record={record} />)}
    </TableFrame>
  );
}

/** The head and the border that the list of tokens and the list of builds share. */
export function TableFrame({ first, label, children }: { first: string; label: string; children: ReactNode }) {
  return (
    <div className="border border-ink bg-panel">
      <div aria-hidden="true" className="grid atlas-columns gap-x-8 border-b border-ink px-5 py-3 text-small text-muted max-md:hidden">
        <span>{first}</span>
        <span className="text-right">{t("atlas.transfers")}</span>
        <span>{t("atlas.w")}</span>
        <span>{t("atlas.m")}</span>
        <span className="w-4" />
      </div>
      <ul aria-label={label}>{children}</ul>
    </div>
  );
}

function Row({ record }: { record: TokenRecord }) {
  const { contract, symbol, label, activity, verdict, basis } = record;
  return (
    <li className="border-rule not-last:border-b" data-contract={contract}>
      <details className="group">
        <summary className={ROW}>
          <span className="min-w-0 max-md:col-span-2 max-md:pr-8">
            <span className="block text-body font-bold wrap-anywhere">{displaySymbol(symbol)}</span>
            <span className="block text-small text-muted">
              <code>{shortAddress(contract)}</code> {label?.project}
            </span>
          </span>
          <span className="tabular max-md:col-span-2 md:text-right">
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
          <Chevron />
        </summary>
        <div className="border-t border-rule px-4 py-5 md:px-5 md:py-6"><Evidence record={record} /></div>
      </details>
    </li>
  );
}

/** Turns when the row, a `group`, is open. */
export function Chevron() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4 fill-none stroke-ink stroke-2 transition-transform group-open:rotate-180 motion-reduce:transition-none max-md:absolute max-md:top-5 max-md:right-4"
    >
      <path d="m3 6 5 5 5-5" />
    </svg>
  );
}

export function Column({ name, stacked = false }: { name: string; stacked?: boolean }) {
  return <span className={`mr-2 text-small text-muted md:sr-only ${stacked ? "max-md:mb-0.5 max-md:block" : ""}`}>{name}</span>;
}

/** The contract of XLM calls itself "native". */
export function displaySymbol(symbol: string | null): string {
  return symbol === "native" ? "XLM" : printable(symbol ?? t("check.unnamed"));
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
