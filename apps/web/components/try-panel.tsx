"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Verdict } from "@wira/core/classify";
import { askTry, type Failure } from "@/lib/ask-check";
import type { Checked } from "@/lib/check-service";
import { t } from "@/lib/text";
import type { TryAnswer } from "@/lib/try-answer";
import { errorLabel, readTryAnswer } from "@/lib/try-view";
import { CheckFailed } from "./check-progress";
import { CopyCommand } from "./copy-command";
import { Id } from "./id";
import { Sign } from "./sign";
import { TONE } from "./verdict";

type State = { step: "idle" | "working" } | { step: "done"; answer: Checked<TryAnswer> } | ({ step: "failed" } & Failure);

interface Props {
  /** Tokens of the atlas with different results. */
  picks: { contract: string; name: string }[];
  /** The customer number of the payment. */
  id: string;
}

/** Runs the contracts of this repository on mainnet, where they do not exist, against a real token. */
export function TryPanel({ picks, id }: Props) {
  const [token, setToken] = useState(picks[0]!);
  const [state, setState] = useState<State>({ step: "idle" });
  const latest = useRef(0);
  const result = useRef<HTMLDivElement>(null);

  const run = async (pick: Props["picks"][number]) => {
    const turn = ++latest.current;
    setToken(pick);
    setState({ step: "working" });
    const next = await askTry(pick.contract, id);
    // A slow answer to an earlier question must not replace a newer one.
    if (turn !== latest.current) return;
    setState("answer" in next ? { step: "done", ...next } : { step: "failed", ...next });
  };

  // On a phone the answer comes below the button.
  useEffect(() => {
    if (state.step === "done") result.current?.scrollIntoView({ block: "nearest" });
  }, [state]);

  const working = state.step === "working";
  const answer = state.step === "done" ? state.answer : null;
  return (
    <section
      id="try"
      aria-labelledby="try-title"
      className="mt-section grid scroll-mt-4 grid-cols-1 gap-x-14 gap-y-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"
      data-step={state.step}
    >
      <div>
        <h2 id="try-title" className="text-heading">{t("try.title")}</h2>
        <p className="mt-3 max-w-measure">{t("try.lead")}</p>
        <div role="group" aria-label={t("try.tokens")} className="mt-2 flex flex-wrap gap-x-6">
          {picks.map((pick) => (
            <button
              key={pick.contract}
              type="button"
              aria-pressed={pick.contract === token.contract}
              onClick={() => void run(pick)}
              className="min-h-touch min-w-touch text-left font-bold underline aria-pressed:decoration-id aria-pressed:decoration-4"
            >
              {pick.name}
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            disabled={working}
            onClick={() => void run(token)}
            className="h-12 shrink-0 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted max-sm:w-full"
          >
            {t(working ? "run.working" : "try.button")}
          </button>
          <p className="text-note font-bold">{t("try.time")}</p>
        </div>
      </div>
      {/* A phone has no room for rows that say nothing yet. */}
      <div ref={result} aria-live="polite" aria-busy={working} className={`scroll-my-4 ${state.step === "idle" ? "max-md:hidden" : ""}`}>
        {state.step === "failed" ? <CheckFailed {...state} onRetry={() => void run(token)} /> : <Result name={token.name} id={id} answer={answer} />}
        {answer && (
          <>
            <p className="mt-3 max-w-measure text-note">
              {t(answer.cache === "hit" ? "try.earlier" : "try.facts", {
                ledger: String(answer.ledger), seconds: answer.seconds, time: `${answer.checked_at.slice(11, 16)} UTC`,
              })}{" "}
              {t(`try.signedBy.${answer.signed_by}`)}
            </p>
            <p className="mt-2 mb-1 text-note text-muted">{t("try.command")}</p>
            <CopyCommand command={`./wira try ${answer.token}`} />
          </>
        )}
      </div>
    </section>
  );
}

/** Both payments as the recipient sees them. Before there is an answer the rows are empty. */
function Result({ name, id, answer }: { name: string; id: string; answer: TryAnswer | null }) {
  const read = answer && readTryAnswer(answer);
  const error = answer?.today.muxed.error;
  return (
    <div className="border-2 border-ink bg-panel">
      <h3 className="bg-ink px-4 py-2 text-note font-bold text-panel sm:px-6 md:py-2.5">{t("try.book", { name })}</h3>
      <Row way="today" verdict={read?.today ?? null} id={id} note={t("try.todayNote", { id })}>
        {error && <code className="text-small font-normal wrap-anywhere text-muted">{errorLabel(error)}</code>}
      </Row>
      <Row way="withWira" verdict={read?.withWira ?? null} id={id} note={t(`try.way.${read?.way ?? "waiting"}`)} />
    </div>
  );
}

function Row({ way, verdict, id, note, children }: { way: "today" | "withWira"; verdict: Verdict | null; id: string; note: string; children?: ReactNode }) {
  return (
    <div data-way={way} data-verdict={verdict} className="flex gap-3 border-t-2 border-ink px-4 py-3 sm:gap-4 sm:px-6 md:py-5">
      <span className={verdict ? TONE[verdict] : "text-field"}><Sign verdict={verdict ?? "plain"} className="mt-0.5 size-6" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-note text-muted">{t(`try.${way}`)}</p>
        <p className="mt-0.5 flex min-h-8 flex-wrap items-center gap-x-3 text-lead font-bold">
          {verdict ? t(`try.result.${verdict}`) : <Unknown />} {verdict === "tags_id" && <Id>{id}</Id>}
          {children}
        </p>
        <p className="mt-1 text-note text-muted">{note}</p>
      </div>
    </div>
  );
}

/** The empty place of the first screen. */
const Unknown = () => <span className="grid size-8 place-items-center rounded-control border-2 border-dashed border-field font-normal text-muted">?</span>;
