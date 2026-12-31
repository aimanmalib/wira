"use client";

import { useState } from "react";
import { readJsonLines } from "@/lib/json-lines";
import { t } from "@/lib/text";
import type { TryEnd, TryLine, TryRow } from "@/lib/try-all";
import { Sign } from "./sign";

type State =
  | { step: "saved" | "failed" }
  | { step: "working"; rows: TryRow[] }
  | { step: "done"; rows: TryRow[]; end: Extract<TryEnd, { ended: "done" }> };

interface Props {
  total: number;
  /** The result of the saved test. */
  today: number;
  withWira: number;
}

/**
 * The result in two rows of the same tokens: each sign is one token, with the yellow id where the payment names its
 * customer. The button runs every token again, and the signs fill in as the answers come.
 */
export function Reach({ total, today, withWira }: Props) {
  const [state, setState] = useState<State>({ step: "saved" });
  const working = state.step === "working";

  const run = async () => {
    const rows: TryRow[] = [];
    let end: TryEnd | undefined;
    setState({ step: "working", rows });
    try {
      const { ok, body } = await fetch("/api/try/all");
      if (ok && body) {
        // Reads past the last line: Chrome reports an answer that is left before its end as a failed request.
        for await (const line of readJsonLines<TryLine>(body)) {
          if ("ended" in line) end = line;
          else {
            rows.push(line);
            setState({ step: "working", rows: [...rows] });
          }
        }
      }
    } catch {
      // The saved result stays, as after any other failure.
    }
    setState(end?.ended === "done" ? { step: "done", rows, end } : { step: "failed" });
  };

  const rows = "rows" in state ? state.rows : null;
  return (
    <div data-reach-step={state.step}>
      <dl className="grid gap-x-14 gap-y-5 lg:grid-cols-2" data-testid="reach">
        <Row name="today" count={rows ? rows.filter((row) => row.today).length : today} total={total} />
        <Row name="withWira" count={rows ? rows.filter((row) => row.with_wira).length : withWira} total={total} />
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          disabled={working}
          onClick={() => void run()}
          className="h-12 shrink-0 rounded-control border border-ink bg-panel px-5 text-note font-bold hover:bg-page disabled:border-field disabled:text-muted max-sm:w-full"
        >
          {t(working ? "run.working" : "reach.run", { total })}
        </button>
        <p role="status" className="max-w-measure text-note">{message(state, total)}</p>
      </div>
    </div>
  );
}

function message(state: State, total: number): string {
  switch (state.step) {
    case "saved":
      return t("reach.time");
    case "working":
      return t("reach.progress", { done: state.rows.length, total });
    case "done":
      return t("try.earlier", { time: `${state.end.checked_at.slice(11, 16)} UTC`, ledger: String(state.end.ledger), seconds: state.end.seconds });
    case "failed":
      return t("reach.failed");
  }
}

function Row({ name, count, total }: { name: "today" | "withWira"; count: number; total: number }) {
  return (
    <div data-reach={name}>
      <dt className="flex items-baseline gap-x-3">
        <b className="tabular text-figure">{count}</b>
        <span className="text-lead font-bold">{t(`reach.${name}`, { total })}</span>
      </dt>
      <dd>
        <p aria-hidden="true" className="mt-2 flex flex-wrap gap-0.75 md:gap-1">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={i < count ? "text-yes" : "text-field"}>
              <Sign verdict={i < count ? "tags_id" : "plain"} className="size-3.75 md:size-4.5" />
            </span>
          ))}
        </p>
        <p className="mt-1.5 text-note text-muted">{t(`reach.${name}Note`)}</p>
      </dd>
    </div>
  );
}
