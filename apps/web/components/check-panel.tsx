"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { TokenRecord } from "@wira/core";
import { printable } from "@wira/core/printable";
import type { CheckFailure } from "@/lib/check-handler";
import type { CheckAnswer } from "@/lib/check-service";
import { t } from "@/lib/text";
import { Evidence } from "./evidence";
import { Payments } from "./payments";
import { VerdictLabel } from "./verdict";

interface Failure {
  failure: CheckFailure | "offline";
  seconds: number;
}

/** `again` says which button asked, so that its answer is next to it. */
type Step =
  | { step: "idle" | "done" }
  | { step: "working"; again: boolean }
  | ({ step: "failed"; again: boolean } & Failure);

interface Props {
  /** The result on show before anyone asks: a token of the atlas. */
  featured: TokenRecord;
  probeId: string;
  examples: { contract: string; symbol: string }[];
  cacheMinutes: number;
}

const BUTTON = "h-12 shrink-0 rounded-control px-5 text-note font-bold";

export function CheckPanel({ featured, probeId, examples, cacheMinutes }: Props) {
  const [step, setStep] = useState<Step>({ step: "idle" });
  const [shown, setShown] = useState<TokenRecord | CheckAnswer>(featured);
  const field = useId();
  const input = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const latest = useRef(0);

  const check = async (address: string, again = false) => {
    if (input.current && !again) input.current.value = address;
    const turn = ++latest.current;
    setStep({ step: "working", again });
    const next = await ask(address);
    // A slow answer to an earlier question must not replace a newer one.
    if (turn !== latest.current) return;
    if ("answer" in next) {
      setShown(next.answer);
      setStep({ step: "done" });
      return;
    }
    setStep({ step: "failed", again, ...next });
    if (WRONG_INPUT.has(next.failure) && !again) input.current?.focus();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void check(input.current?.value ?? "");
  };

  // A link can carry a token. The form also lands here when it is sent before this script has loaded.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (token !== null) void check(token);
  }, []);

  // The form is below the result, so on a phone a new answer can be above the screen.
  useEffect(() => {
    if (step.step === "done") result.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const working = step.step === "working";
  const again = "again" in step && step.again;
  const wrongInput = step.step === "failed" && !again && WRONG_INPUT.has(step.failure);
  return (
    <section aria-labelledby={`${field}-title`} className="border-2 border-ink bg-panel p-4 sm:p-6" data-step={step.step} data-contract={shown.contract}>
      <div ref={result} className="scroll-mt-4" aria-live="polite">
        <Result id={`${field}-title`} record={shown} probeId={probeId} cacheMinutes={cacheMinutes} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          disabled={working}
          onClick={() => void check(shown.contract, true)}
          className={`${BUTTON} bg-ink text-panel hover:bg-muted disabled:bg-muted`}
        >
          {t(working && again ? "check.measuring" : "check.again")}
        </button>
        <p className="text-note">{t("check.promise")}</p>
      </div>
      <div aria-live="polite">{again && <Progress step={step} />}</div>
      <Verdicts record={shown} />

      <form onSubmit={submit} noValidate className="mt-3 border-t border-ink pt-4">
        <h3 className="text-body">{t("check.another")}</h3>
        <label htmlFor={field} className="mt-1 block text-note text-muted">{t("check.label")}</label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            id={field}
            ref={input}
            name="token"
            placeholder={t("check.placeholder")}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={wrongInput}
            aria-describedby={`${field}-status`}
            className="h-12 min-w-0 flex-[1_1_12rem] rounded-control border border-field bg-panel px-3 font-mono text-body caret-ink placeholder:text-muted aria-invalid:border-no"
          />
          <button
            type="submit"
            disabled={working}
            className={`${BUTTON} border border-ink bg-panel hover:bg-page disabled:border-field disabled:text-muted max-sm:w-full`}
          >
            {t(working && !again ? "check.working" : "check.submit")}
          </button>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 text-note">
          <p className="text-muted">{t("check.examples")}</p>
          {examples.map(({ contract, symbol }) => (
            <button
              key={contract}
              type="button"
              onClick={() => void check(contract)}
              className="min-h-touch min-w-touch text-left font-bold underline"
            >
              {printable(symbol)}
            </button>
          ))}
        </div>
      </form>
      <div id={`${field}-status`} aria-live="polite">{!again && <Progress step={step} />}</div>
    </section>
  );
}

function Progress({ step }: { step: Step }) {
  if (step.step === "working") return <p className="mt-3 text-note">{t("check.workingNote")}</p>;
  if (step.step !== "failed") return null;
  return <p className="mt-3 text-note font-bold text-no">{t(`failure.${step.failure}`, { seconds: step.seconds })}</p>;
}

function Result({ id, record, probeId, cacheMinutes }: { id: string; record: TokenRecord | CheckAnswer; probeId: string; cacheMinutes: number }) {
  return (
    <>
      <h2 id={id} className="text-heading wrap-anywhere">
        {t("check.title", { symbol: printable(record.symbol ?? t("check.unnamed")) })}
      </h2>
      <p className="mt-1 text-small text-muted">{measuredAt(record, cacheMinutes)}</p>
      <Payments record={record} id={probeId} />
    </>
  );
}

function Verdicts({ record }: { record: TokenRecord }) {
  const { verdict, basis } = record;
  return (
    <>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 text-note">
        <div>
          <dt className="text-muted">{t("evidence.toW")}</dt>
          <dd className="mt-1" data-verdict-w={verdict.w}><VerdictLabel verdict={verdict.w} basis={basis.w} /></dd>
        </div>
        <div>
          <dt className="text-muted">{t("evidence.toM")}</dt>
          <dd className="mt-1" data-verdict-m={verdict.m}><VerdictLabel verdict={verdict.m} basis={basis.m} /></dd>
        </div>
      </dl>
      <details className="mt-1">
        <summary className="inline-flex min-h-touch cursor-pointer items-center text-note font-bold underline">
          {t("check.evidence")}
        </summary>
        <div className="py-3"><Evidence record={record} /></div>
      </details>
    </>
  );
}

function measuredAt(record: TokenRecord | CheckAnswer, minutes: number): string {
  const ledger = String(record.ledger);
  if (!("cache" in record)) return t("check.saved", { ledger });
  if (record.cache === "miss") return t("check.fresh", { ledger });
  return t("check.cached", { ledger, time: record.checked_at.slice(11, 16) + " UTC", minutes });
}

const WRONG_INPUT = new Set<CheckFailure | "offline">([
  "missing_token",
  "invalid_address",
  "account_address",
  "muxed_address",
  "not_found",
]);

async function ask(token: string): Promise<{ answer: CheckAnswer } | Failure> {
  try {
    const response = await fetch(`/api/check?${new URLSearchParams({ token: token.trim() })}`);
    const body = (await response.json()) as CheckAnswer | { error: CheckFailure };
    if ("error" in body) {
      return { failure: body.error, seconds: Number(response.headers.get("Retry-After") ?? 0) };
    }
    return { answer: body };
  } catch {
    return { failure: "offline", seconds: 0 };
  }
}
