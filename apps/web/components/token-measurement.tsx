"use client";

import { useState } from "react";
import type { PaidPair, TokenRecord } from "@wira/core";
import type { Basis, Verdict } from "@wira/core/classify";
import { askCheck, measuredAt, type Failure } from "@/lib/ask-check";
import type { CheckAnswer } from "@/lib/check-service";
import { t } from "@/lib/text";
import { PaymentPair } from "./payments";
import { VerdictLabel } from "./verdict";

type Step = { step: "idle" | "working" | "done" } | ({ step: "failed" } & Failure);

/** Both results of one token with the payments behind them: those of the atlas, until someone asks for new ones. */
export function TokenMeasurement({ saved, probeId, cacheMinutes }: { saved: TokenRecord; probeId: string; cacheMinutes: number }) {
  const [step, setStep] = useState<Step>({ step: "idle" });
  const [shown, setShown] = useState<TokenRecord | CheckAnswer>(saved);
  const measure = async () => {
    setStep({ step: "working" });
    const next = await askCheck(saved.contract);
    if ("answer" in next) setShown(next.answer);
    setStep("answer" in next ? { step: "done" } : { step: "failed", ...next });
  };
  const working = step.step === "working";
  const same = shown.verdict.w === saved.verdict.w && shown.verdict.m === saved.verdict.m;
  const { verdict, basis, dynamic } = shown;
  return (
    <div data-measure={step.step}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          disabled={working}
          onClick={() => void measure()}
          className="h-12 shrink-0 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted"
        >
          {t(working ? "check.measuring" : "check.again")}
        </button>
        <p className="text-note">{t("check.promise")}</p>
      </div>
      <div aria-live="polite" className="mt-3 max-w-measure text-note">
        <p className="text-muted">{measuredAt(shown, cacheMinutes)}</p>
        {working && <p className="mt-1">{t("check.workingNote")}</p>}
        {step.step === "done" && <p className="mt-1 font-bold">{t(same ? "token.same" : "token.changed", { ledger: String(saved.ledger) })}</p>}
        {step.step === "failed" && <p className="mt-1 font-bold text-no">{t(`failure.${step.failure}`, { seconds: step.seconds })}</p>}
      </div>
      <div className="mt-8 grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-2">
        <Destination to="w" title={t("evidence.toW")} verdict={verdict.w} basis={basis.w} pair={dynamic.contract_dest} probeId={probeId} />
        <Destination to="m" title={t("evidence.toM")} verdict={verdict.m} basis={basis.m} pair={dynamic.account_dest} probeId={probeId} />
      </div>
    </div>
  );
}

interface DestinationProps {
  to: "w" | "m";
  title: string;
  verdict: Verdict;
  basis: Basis;
  pair: PaidPair | null;
  probeId: string;
}

function Destination({ to, title, verdict, basis, pair, probeId }: DestinationProps) {
  return (
    <section aria-labelledby={`to-${to}`} data-destination={to} data-verdict={verdict}>
      <h2 id={`to-${to}`} className="text-heading">{title}</h2>
      <p className="mt-3"><VerdictLabel verdict={verdict} basis={basis} /></p>
      <p className="mt-2 max-w-measure">{t(`token.meaning.${basis === "sac" ? "sac" : verdict}`)}</p>
      <PaymentPair pair={pair} id={probeId} />
    </section>
  );
}
