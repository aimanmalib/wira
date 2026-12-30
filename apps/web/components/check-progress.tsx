"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Failure } from "@/lib/ask-check";
import { t } from "@/lib/text";
import { Sign } from "./sign";

/** Failures that the same question can get past later. The others need a different address. */
const PASSING = new Set<Failure["failure"]>(["rate_limited", "unreachable", "timeout", "failed", "offline"]);

/** What a check is doing while it runs. */
export function CheckRunning() {
  const seconds = useSeconds();
  return (
    <Notice sign={<Ring />} edge="border-field">
      <p>{t("check.workingNote")}</p>
      {/* Not read aloud: it changes each second. */}
      <p aria-hidden="true" className="tabular mt-1 font-bold" data-testid="elapsed">{t("check.elapsed", { seconds })}</p>
    </Notice>
  );
}

/** Why there is no new answer, what still stands, and the way on. */
export function CheckFailed({ failure, seconds, kept, onRetry }: Failure & { kept?: string | undefined; onRetry: () => void }) {
  const passed = useSeconds();
  return (
    <Notice sign={<span className="text-no"><Sign verdict="unknown" /></span>} edge="border-no">
      <p className="font-bold">{t(`failure.${failure}`, { seconds })}</p>
      {kept && <p className="mt-1">{kept}</p>}
      {PASSING.has(failure) && (
        <button
          type="button"
          onClick={onRetry}
          disabled={passed < seconds}
          className="mt-3 h-12 rounded-control border border-ink bg-panel px-5 font-bold hover:bg-page disabled:border-field disabled:text-muted"
        >
          {t("check.retry")}
        </button>
      )}
    </Notice>
  );
}

/** A result without a payment: no address was found that could pay. */
export function NoPayment() {
  return (
    <Notice sign={<span className="text-muted"><Sign verdict="not_sep41" /></span>} edge="border-dashed border-field">
      <p className="font-bold">{t("check.none")}</p>
      <p className="mt-1">{t("evidence.notSimulated")}</p>
    </Notice>
  );
}

function Notice({ sign, edge, children }: { sign: ReactNode; edge: string; children: ReactNode }) {
  return (
    <div className={`mt-3 flex max-w-measure gap-3 border bg-panel p-3 text-note ${edge}`}>
      {sign}
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </div>
  );
}

/** The ring of the signs, still open: no verdict yet. */
function Ring() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0 fill-none stroke-ink stroke-2 motion-safe:animate-spin">
      <circle cx="12" cy="12" r="9.5" strokeDasharray="44 16" />
    </svg>
  );
}

/** Whole seconds since this was put on the page. */
function useSeconds(): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}
