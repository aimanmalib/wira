"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { printable } from "@wira/core/printable";
import type { CheckFailure } from "@/lib/check-handler";
import type { CheckAnswer } from "@/lib/check-service";
import { t } from "@/lib/text";
import { Evidence } from "./evidence";
import { VerdictLabel } from "./verdict";

type State =
  | { step: "idle" }
  | { step: "working" }
  | { step: "done"; answer: CheckAnswer }
  | { step: "failed"; failure: CheckFailure | "offline"; seconds: number };

interface Props {
  examples: { contract: string; symbol: string }[];
  cacheMinutes: number;
}

export function CheckPanel({ examples, cacheMinutes }: Props) {
  const [state, setState] = useState<State>({ step: "idle" });
  const field = useId();
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  const check = async (address: string) => {
    if (input.current) input.current.value = address;
    const turn = ++latest.current;
    setState({ step: "working" });
    const next = await ask(address);
    // A slow answer to an earlier question must not replace a newer one.
    if (turn !== latest.current) return;
    setState(next);
    if (next.step === "failed" && WRONG_INPUT.has(next.failure)) input.current?.focus();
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

  const failed = state.step === "failed";
  return (
    <section aria-labelledby={`${field}-title`} className="border-2 border-ink bg-panel p-5 sm:p-6" data-step={state.step}>
      <h2 id={`${field}-title`} className="text-heading">{t("check.title")}</h2>
      <p className="mt-2 text-note text-muted">{t("check.lead")}</p>
      <form onSubmit={submit} noValidate className="mt-5">
        <label htmlFor={field} className="block text-note font-bold">{t("check.label")}</label>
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
            aria-invalid={failed && WRONG_INPUT.has(state.failure)}
            aria-describedby={`${field}-answer`}
            className="h-12 min-w-0 flex-[1_1_14rem] rounded-control border border-field bg-panel px-3 font-mono text-body caret-ink placeholder:text-muted aria-invalid:border-no"
          />
          <button
            type="submit"
            disabled={state.step === "working"}
            className="h-12 shrink-0 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted max-sm:w-full"
          >
            {t(state.step === "working" ? "check.working" : "check.submit")}
          </button>
        </div>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 text-note">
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
      <div id={`${field}-answer`} aria-live="polite">
        {state.step === "working" && <p className="mt-3 border-t border-rule pt-4 text-note">{t("check.workingNote")}</p>}
        {failed && (
          <p className="mt-3 border-t border-rule pt-4 text-note font-bold text-no">
            {t(`failure.${state.failure}`, { seconds: state.seconds })}
          </p>
        )}
        {state.step === "done" && <Answer answer={state.answer} cacheMinutes={cacheMinutes} />}
      </div>
    </section>
  );
}

function Answer({ answer, cacheMinutes }: { answer: CheckAnswer; cacheMinutes: number }) {
  const { verdict, basis } = answer;
  const ledger = String(answer.ledger);
  return (
    <div className="mt-3 border-t border-rule pt-4" data-contract={answer.contract}>
      <h3 className="text-lead wrap-anywhere">
        {t("check.resultTitle", { symbol: printable(answer.symbol ?? t("check.unnamed")) })}
      </h3>
      <dl className="mt-3 grid gap-3 text-note">
        <div>
          <dt className="text-muted">{t("evidence.toW")}</dt>
          <dd className="mt-1" data-verdict-w={verdict.w}><VerdictLabel verdict={verdict.w} basis={basis.w} /></dd>
        </div>
        <div>
          <dt className="text-muted">{t("evidence.toM")}</dt>
          <dd className="mt-1" data-verdict-m={verdict.m}><VerdictLabel verdict={verdict.m} basis={basis.m} /></dd>
        </div>
      </dl>
      <p className="mt-3 text-small text-muted">
        {answer.cache === "miss"
          ? t("check.fresh", { ledger })
          : t("check.cached", { ledger, time: answer.checked_at.slice(11, 16) + " UTC", minutes: cacheMinutes })}
      </p>
      <details className="mt-2">
        <summary className="inline-flex min-h-touch cursor-pointer items-center text-note font-bold underline">
          {t("check.evidence")}
        </summary>
        <div className="pt-3"><Evidence record={answer} /></div>
      </details>
    </div>
  );
}

const WRONG_INPUT = new Set<CheckFailure | "offline">([
  "missing_token",
  "invalid_address",
  "account_address",
  "muxed_address",
  "not_found",
]);

async function ask(token: string): Promise<State> {
  try {
    const response = await fetch(`/api/check?${new URLSearchParams({ token: token.trim() })}`);
    const body = (await response.json()) as CheckAnswer | { error: CheckFailure };
    if ("error" in body) {
      return { step: "failed", failure: body.error, seconds: Number(response.headers.get("Retry-After") ?? 0) };
    }
    return { step: "done", answer: body };
  } catch {
    return { step: "failed", failure: "offline", seconds: 0 };
  }
}
