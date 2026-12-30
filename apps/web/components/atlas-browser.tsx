"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { choose, EVERYTHING, firstRows, ORDERS, resultCounts, type Choice, type Entry, type Order, type Result } from "@/lib/atlas-filter";
import { t } from "@/lib/text";
import { Fold } from "./fold";
import { ITEM, TableFrame } from "./table-frame";

const FIELD = "h-12 w-full rounded-control border border-field bg-panel text-body text-ink";

interface Props {
  rows: (Entry & { row: ReactNode })[];
  label: string;
  smallBelow: number;
  /** How many of the busiest tokens a phone shows at first, besides the labelled ones. */
  busiest: number;
}

/**
 * The tokens of the atlas, with the controls that narrow and order them. The rows come from the server, so the whole
 * table is there without JavaScript, and an open row stays open while the choice changes. A phone starts with the first
 * rows and a button for the others.
 */
export function AtlasBrowser({ rows, label, smallBelow, busiest }: Props) {
  const [choice, setChoice] = useState<Choice>(EVERYTHING);
  const [ready, setReady] = useState(false);
  const [all, setAll] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => setReady(true), []);
  const change = (part: Partial<Choice>) => setChoice((now) => ({ ...now, ...part }));
  const shown = choose(rows, choice);
  const total = rows.length;
  const first = firstRows(shown, choice, busiest);
  const folded = !all && first.size < shown.length;
  const showAll = () => {
    flushSync(() => setAll(true));
    // The button is gone, so the focus goes to the first row that it brought.
    const next = shown.find(({ contract }) => !first.has(contract))!;
    list.current?.querySelector<HTMLElement>(`[data-contract="${next.contract}"] summary`)?.focus({ preventScroll: true });
  };

  return (
    <>
      {/* Before the script runs a choice would have no effect, so none can be made. */}
      <fieldset disabled={!ready} className="grid grid-cols-1 gap-x-4 gap-y-3 text-note md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <legend className="sr-only">{t("filter.legend")}</legend>
        <label className="grid gap-1">
          {t("filter.search")}
          <input
            type="search"
            value={choice.query}
            onChange={({ target }) => change({ query: target.value })}
            placeholder={t("filter.placeholder")}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${FIELD} appearance-none px-3 caret-ink placeholder:text-muted`}
          />
        </label>
        <Fold title={t("filter.more")} size="text-note" className="md:contents" bodyClassName="md:contents">
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 min-[22.5rem]:grid-cols-2 md:contents">
            <Select name={t("filter.result")} value={choice.result} onChange={(value) => change({ result: value as Result | "all" })}>
              <option value="all">{t("filter.all", { count: total })}</option>
              {resultCounts(rows).map(({ result, count }) => (
                <option key={result} value={result}>{t(`filter.${result}`, { count })}</option>
              ))}
            </Select>
            <Select name={t("filter.order")} value={choice.order} onChange={(value) => change({ order: value as Order })}>
              {ORDERS.map((order) => <option key={order} value={order}>{t(`filter.${order}`)}</option>)}
            </Select>
            <label className="col-span-full flex min-h-touch cursor-pointer items-center gap-3 justify-self-start">
              <input
                type="checkbox"
                checked={choice.atLeast > 0}
                onChange={({ target }) => change({ atLeast: target.checked ? smallBelow : 0 })}
                className="size-5 accent-ink"
              />
              {t("filter.hideSmall", { below: smallBelow })}
            </label>
          </div>
        </Fold>
      </fieldset>
      <p role="status" className="tabular mb-3 max-md:mt-3 text-note text-muted" data-testid="shown">
        {folded && <span className="md:hidden">{t("filter.shown", { count: first.size, total })}</span>}
        <span className={folded ? "max-md:hidden" : ""}>{t("filter.shown", { count: shown.length, total })}</span>
      </p>
      {shown.length > 0 ? (
        <div ref={list}>
          <TableFrame first={t("atlas.token")} label={label} way>
            {shown.map(({ contract, row }) => (
              <li key={contract} data-contract={contract} className={`${ITEM} ${folded && !first.has(contract) ? "phone-folded" : ""}`}>{row}</li>
            ))}
          </TableFrame>
          {folded && (
            <button
              type="button"
              onClick={showAll}
              className="mt-3 h-12 w-full rounded-control border border-ink bg-panel px-5 text-note font-bold md:hidden"
            >
              {t("filter.showAll", { total })}
            </button>
          )}
        </div>
      ) : (
        <div className="border border-ink bg-panel px-4 py-8 md:px-5" data-testid="no-match">
          <p className="text-lead font-bold">{t("filter.none")}</p>
          <p className="mt-2 max-w-measure text-note">
            {t("filter.noneHint")} <a href="#check" className="underline">{t("filter.noneCheck")}</a>
          </p>
          <button
            type="button"
            onClick={() => setChoice(EVERYTHING)}
            className="mt-5 h-12 rounded-control border border-ink bg-panel px-5 text-note font-bold hover:bg-page"
          >
            {t("filter.reset")}
          </button>
        </div>
      )}
    </>
  );
}

function Select({ name, value, onChange, children }: { name: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="grid content-start gap-1">
      {name}
      <span className="relative">
        <select value={value} onChange={({ target }) => onChange(target.value)} className={`${FIELD} cursor-pointer appearance-none truncate pr-9 pl-3`}>
          {children}
        </select>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="pointer-events-none absolute top-4 right-3 size-4 fill-none stroke-ink stroke-2">
          <path d="m3 6 5 5 5-5" />
        </svg>
      </span>
    </label>
  );
}
