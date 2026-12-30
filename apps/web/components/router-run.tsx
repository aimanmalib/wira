"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DemoStep } from "@wira/core/router-demo";
import { shortAddress, splitMuxed } from "@/lib/address";
import { readJsonLines } from "@/lib/json-lines";
import type { recordedRun } from "@/lib/recorded-run";
import type { RunRejection } from "@/lib/router-demo-handler";
import type { RunFailure, RunLine } from "@/lib/router-demo-service";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import { Id } from "./id";
import { Sign } from "./sign";

const ORDER = ["funded", "refused", "routed", "event"] as const;

/** The mock token has 7 decimals. */
const DECIMALS = 7;

type State =
  | { phase: "idle" }
  | { phase: "running"; steps: DemoStep[]; ahead: number }
  | { phase: "done"; steps: DemoStep[] }
  | { phase: "recorded"; reason: RunFailure | "offline" }
  | { phase: "limited"; reason: "busy" | "visitor_limit" | "site_limit"; time: string };

export function RouterRun({ recorded }: { recorded: ReturnType<typeof recordedRun> }) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const visit = useRef<AbortController>(null);
  useEffect(() => () => visit.current?.abort(), []);

  const start = async () => {
    const { signal } = (visit.current = new AbortController());
    setState({ phase: "running", steps: [], ahead: 0 });
    for await (const next of follow(signal)) if (!signal.aborted) setState(next);
  };

  const running = state.phase === "running";
  const steps = state.phase === "recorded" ? recorded.steps : running || state.phase === "done" ? state.steps : [];
  return (
    <section id="run" aria-labelledby="run-title" className="mt-section scroll-mt-4" data-phase={state.phase}>
      <div className="grid grid-cols-1 gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div>
          <h2 id="run-title" className="text-heading">{t("run.title")}</h2>
          <p className="mt-3 max-w-measure">{t("run.lead")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button
              type="button"
              onClick={() => void start()}
              disabled={running}
              className="h-12 shrink-0 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted max-sm:w-full"
            >
              {t(running ? "run.working" : state.phase === "idle" ? "run.button" : "run.again")}
            </button>
            <p className="text-note font-bold">{t("run.time")}</p>
          </div>
          <p className="mt-3 max-w-measure text-note text-muted">{t("run.label")}</p>
          <p role="status" className="mt-5 max-w-measure text-note font-bold">{message(state)}</p>
        </div>
        <div>
          {state.phase === "recorded" && (
            <p className="border-2 border-b-0 border-ink bg-ink px-4 py-2 text-note font-bold text-panel">
              {t("run.recorded", { date: recorded.date })}
            </p>
          )}
          <ol aria-label={t(state.phase === "recorded" ? "run.recorded" : "run.listLive", { date: recorded.date })} className="border-2 border-ink bg-panel text-note">
            {ORDER.map((name, i) => {
              const found = steps[i];
              const active = running && state.ahead === 0 && i === steps.length;
              return (
                <li key={name} data-run-step={name} data-state={found ? "done" : active ? "active" : "pending"} className="flex gap-3 border-rule px-4 py-3.5 not-last:border-b">
                  <Mark name={name} state={found ? "done" : active ? "active" : "pending"} />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <h3 className={found || active ? "" : "text-muted"}>{t(`run.${name}`)}</h3>
                    {found && <div className="mt-1 text-muted">{outcome(found)}</div>}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}

function message(state: State): string {
  switch (state.phase) {
    case "idle":
      return "";
    case "running":
      if (state.ahead > 0) return t("run.waiting", { ahead: state.ahead });
      return state.steps.length < ORDER.length ? t("run.now", { step: t(`run.${ORDER[state.steps.length]}`) }) : t("run.done");
    case "done":
      return t("run.done");
    case "recorded":
      return t(`run.${state.reason}`);
    case "limited":
      return t(`run.${state.reason}`, { time: state.time });
  }
}

function outcome(found: DemoStep): ReactNode {
  switch (found.step) {
    case "funded": {
      const { before, id, after } = splitMuxed(found.to);
      return (
        <>
          <p>{t("run.fundedNote", { amount: whole(found.amount) })}</p>
          <p className="mt-1 font-mono text-small break-all text-ink">
            {before}<mark className="bg-id text-on-id">{id}</mark>{after}
          </p>
        </>
      );
    }
    case "refused":
      return (
        <p>
          <code className="font-bold text-no wrap-anywhere">{found.error}</code>
          <span className="block">{t("run.refusedNote", { ledger: String(found.ledger) })}</span>
        </p>
      );
    case "routed":
      return (
        <p className="-mb-2.5 sm:-mt-2.5">
          {t("run.routedNote")}{" "}
          <a href={explorerUrl("testnet", "tx", found.tx)} className="inline-flex min-h-touch flex-wrap items-center gap-x-2 text-ink underline">
            {t("run.transaction")} <code className="text-small">{shortAddress(found.tx)}</code>
          </a>
        </p>
      );
    case "event":
      return <p>{t("run.eventNote", { amount: whole(found.amount) })} <Id>{found.id}</Id></p>;
  }
}

/** "250000000" is 25 of a token with 7 decimals. The demo pays whole tokens. */
const whole = (amount: string) => amount.slice(0, -DECIMALS);

/** The ring is the address that is paid, as in the atlas: struck out when refused, with the yellow id at the end. */
function Mark({ name, state }: { name: (typeof ORDER)[number]; state: "pending" | "active" | "done" }) {
  if (state === "done" && name === "refused") return <span className="text-no"><Sign verdict="rejects" /></span>;
  if (state === "done" && name === "event") return <span className="text-yes"><Sign verdict="tags_id" /></span>;
  const tone = { pending: "stroke-field", active: "stroke-ink motion-safe:animate-spin", done: "stroke-yes" }[state];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 fill-none stroke-2 ${tone}`}>
      <circle cx="12" cy="12" r="9.5" strokeDasharray={{ pending: "3.6 2.37", active: "44 16", done: undefined }[state]} />
      {state === "done" && <path d="m7.5 12.5 3 3 6-6.5" />}
    </svg>
  );
}

/** Starts a run and yields what to show after each line of the answer. */
async function* follow(signal: AbortSignal): AsyncGenerator<State> {
  const steps: DemoStep[] = [];
  try {
    const response = await fetch("/api/demo/router", { method: "POST", signal });
    if (response.status === 429) {
      const { error } = (await response.json()) as { error: RunRejection };
      if (error === "busy" || error === "visitor_limit" || error === "site_limit") {
        yield { phase: "limited", reason: error, time: clock(Number(response.headers.get("Retry-After") ?? 0)) };
        return;
      }
    }
    if (!response.ok || !response.body) {
      yield { phase: "recorded", reason: "failed" };
      return;
    }
    for await (const line of readJsonLines<RunLine>(response.body)) {
      if (line.step === "stopped") {
        yield { phase: "recorded", reason: line.reason };
        return;
      }
      if (line.step === "waiting") {
        yield { phase: "running", steps: [], ahead: line.ahead };
        continue;
      }
      if (line.step !== "started") steps.push(line);
      yield { phase: "running", steps: [...steps], ahead: 0 };
    }
  } catch {
    // The connection ended early. What to show is decided below.
  }
  yield steps.length === ORDER.length ? { phase: "done", steps } : { phase: "recorded", reason: "offline" };
}

/** The visitor's own time of day, `seconds` from now, rounded up to the minute. */
function clock(seconds: number): string {
  const minute = 60_000;
  const at = Math.ceil((Date.now() + seconds * 1000) / minute) * minute;
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
