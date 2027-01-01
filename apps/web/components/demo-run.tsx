"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Verdict } from "@wira/core/classify";
import { shortAddress } from "@/lib/address";
import type { RunRejection } from "@/lib/demo-run-handler";
import type { RunFailure, RunLine } from "@/lib/demo-run-service";
import { readJsonLines } from "@/lib/json-lines";
import type { RecordedRun } from "@/lib/recorded-run";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import { Fold } from "./fold";
import { Sign } from "./sign";
import { TONE } from "./verdict";

/** The mock token has 7 decimals. */
const DECIMALS = 7;

export type RunState<Step> =
  | { phase: "idle" }
  | { phase: "running"; steps: Step[]; ahead: number }
  | { phase: "done"; steps: Step[] }
  | { phase: "recorded"; reason: RunFailure | "offline" }
  | { phase: "limited"; reason: "busy" | "visitor_limit" | "site_limit"; time: string };

interface Props<Step> {
  id: string;
  endpoint: string;
  /** Its texts in the message file: title, lead, button, time, label, done, and one for each step. */
  texts: string;
  /** Name of each step in order, as in the texts. */
  order: string[];
  recorded: RecordedRun<Step>;
  /** What a step found. `saved` when it is from the recorded run. */
  outcome: (found: Step, saved: boolean) => ReactNode;
  /** Steps whose sign shows a result, instead of a tick. */
  signs: Record<string, Verdict>;
}

/** The state of a demo with this many steps, and the function that starts a run. */
export function useRun<Step>(length: number) {
  const [state, setState] = useState<RunState<Step>>({ phase: "idle" });
  const visit = useRef<AbortController>(null);
  useEffect(() => () => visit.current?.abort(), []);

  const start = async (endpoint: string) => {
    const { signal } = (visit.current = new AbortController());
    setState({ phase: "running", steps: [], ahead: 0 });
    for await (const next of follow<Step>(endpoint, length, signal)) if (!signal.aborted) setState(next);
  };
  return { state, start };
}

/** What to show: the steps so far, or those of the recorded run when this one ended early. */
export function stepsOf<Step>(state: RunState<Step>, recorded: RecordedRun<Step>): Step[] {
  if (state.phase === "recorded") return recorded.steps;
  return state.phase === "running" || state.phase === "done" ? state.steps : [];
}

/** A button that runs a fixed demo on testnet, and its steps as they are done. */
export function DemoRun<Step>(props: Props<Step>) {
  const { id, endpoint, texts, order } = props;
  const { state, start } = useRun<Step>(order.length);
  const running = state.phase === "running";
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="-mt-px scroll-mt-4" data-phase={state.phase}>
      <Fold title={t(`${texts}.title`)} as="h2" size="text-heading" titleId={`${id}-title`} folds="always">
        <div className="grid grid-cols-1 gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <div>
            <p className="max-w-measure">{t(`${texts}.lead`)}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <button
                type="button"
                onClick={() => void start(endpoint)}
                disabled={running}
                className="h-12 shrink-0 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted max-sm:w-full"
              >
                {running ? t("run.working") : state.phase === "idle" ? t(`${texts}.button`) : t("run.again")}
              </button>
              <p className="text-note font-bold">{t(`${texts}.time`)}</p>
            </div>
            <p className="mt-3 max-w-measure text-note text-muted">{t(`${texts}.label`)}</p>
            <p role="status" className="mt-5 max-w-measure text-note font-bold">{runMessage(state, texts, order)}</p>
          </div>
          {/* On a phone the steps would be a screen of empty boxes before anything has run. */}
          <div className={state.phase === "idle" ? "phone-folded" : ""}>
            <RunSteps {...props} state={state} />
          </div>
        </div>
      </Fold>
    </section>
  );
}

/** Each step of a run with what it found, or of the recorded run when this one ended early. */
export function RunSteps<Step>({ texts, order, recorded, outcome, signs, state }: Omit<Props<Step>, "id" | "endpoint"> & { state: RunState<Step> }) {
  const steps = stepsOf(state, recorded);
  return (
    <>
      {state.phase === "recorded" && (
        <p className="border-2 border-b-0 border-ink bg-ink px-4 py-2 text-note font-bold text-panel">{t("run.recorded", { date: recorded.date })}</p>
      )}
      <ol aria-label={t(state.phase === "recorded" ? "run.recorded" : "run.listLive", { date: recorded.date })} className="border-2 border-ink bg-panel text-note">
        {order.map((name, i) => {
          const found = steps[i];
          const active = state.phase === "running" && state.ahead === 0 && i === steps.length;
          return (
            <li key={name} data-run-step={name} data-state={found ? "done" : active ? "active" : "pending"} className="flex gap-3 border-rule px-4 py-3.5 not-last:border-b">
              <Mark sign={signs[name]} state={found ? "done" : active ? "active" : "pending"} />
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className={found || active ? "" : "text-muted"}>{t(`${texts}.${name}`)}</h3>
                {found && <div className="mt-1 text-muted">{outcome(found, state.phase === "recorded")}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** One line on how the run is going, or why it ended. */
export function runMessage<Step>(state: RunState<Step>, texts: string, order: string[]): string {
  switch (state.phase) {
    case "idle":
      return "";
    case "running": {
      if (state.ahead > 0) return t("run.waiting", { ahead: state.ahead });
      const next = order[state.steps.length];
      return next ? t("run.now", { step: t(`${texts}.${next}`) }) : t(`${texts}.done`);
    }
    case "done":
      return t(`${texts}.done`);
    case "recorded":
      return t(`run.${state.reason}`);
    case "limited":
      return t(`run.${state.reason}`, { time: state.time });
  }
}

export function TransactionLink({ hash }: { hash: string }) {
  return (
    <a href={explorerUrl("testnet", "tx", hash)} className="inline-flex min-h-touch flex-wrap items-center gap-x-2 text-ink underline">
      {t("run.transaction")} <code className="text-small">{shortAddress(hash)}</code>
    </a>
  );
}

/** "250000000" is 25 of a token with 7 decimals. The demo pays whole tokens. */
export const whole = (amount: string) => amount.slice(0, -DECIMALS);

/** The ring is the address that is paid, as in the atlas: struck out when refused, with the yellow id when it is named. */
function Mark({ sign, state }: { sign: Verdict | undefined; state: "pending" | "active" | "done" }) {
  if (state === "done" && sign) return <span className={TONE[sign]}><Sign verdict={sign} /></span>;
  const tone = { pending: "stroke-field", active: "stroke-ink motion-safe:animate-spin", done: "stroke-yes" }[state];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 fill-none stroke-2 ${tone}`}>
      <circle cx="12" cy="12" r="9.5" strokeDasharray={{ pending: "3.6 2.37", active: "44 16", done: undefined }[state]} />
      {state === "done" && <path d="m7.5 12.5 3 3 6-6.5" />}
    </svg>
  );
}

/** Starts a run and yields what to show after each line of the answer. */
async function* follow<Step>(endpoint: string, length: number, signal: AbortSignal): AsyncGenerator<RunState<Step>> {
  const steps: Step[] = [];
  try {
    const response = await fetch(endpoint, { method: "POST", signal });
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
    for await (const line of readJsonLines<RunLine<{ step: "" } & Step>>(response.body)) {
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
  yield steps.length === length ? { phase: "done", steps } : { phase: "recorded", reason: "offline" };
}

/** The visitor's own time of day, `seconds` from now, rounded up to the minute. */
function clock(seconds: number): string {
  const minute = 60_000;
  const at = Math.ceil((Date.now() + seconds * 1000) / minute) * minute;
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
