"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import type { DepositStep } from "@wira/core/deposit-demo";
import type { recordedDeposit } from "@/lib/recorded-run";
import { customerNumber } from "@/lib/customer-number";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import { RunSteps, runMessage, stepsOf, TransactionLink, useRun, whole } from "./demo-run";
import { Id, MuxedAddress } from "./id";
import { Sign } from "./sign";

/** Stroops in one XLM have this many zeros. */
const XLM_DECIMALS = 7;
const TEXTS = "run.deposit";

/** "paid2" is the second payment to the same address. */
const nameOf = (found: DepositStep) => ("round" in found ? `${found.step}${found.round}` : found.step);

interface Props {
  /** Without testnet runs the first screen is the title and the two entries. */
  enabled: boolean;
  recorded: ReturnType<typeof recordedDeposit>;
  /** The number in the field before the visitor types. */
  example: string;
  /** Title and lead, above the field. */
  children: ReactNode;
}

/** The first screen: the number that a visitor types goes out in a testnet payment and comes back in the event. */
export function DepositRun({ enabled, recorded, example, children }: Props) {
  const { state, start } = useRun<DepositStep>(recorded.steps.length);
  const [typed, setTyped] = useState(example);
  const [sent, setSent] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const order = recorded.steps.map(nameOf);
  const running = state.phase === "running";
  const credited = stepsOf(state, recorded).filter((found) => found.step === "credited");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const number = customerNumber(typed);
    setWrong(number === null);
    if (number === null) return;
    setSent(String(number));
    void start(`/api/demo/deposit?id=${number}`);
  };
  return (
    <section
      id="run"
      aria-labelledby="page-title"
      className="grid scroll-mt-4 grid-cols-1 gap-x-14 gap-y-5 pt-2 md:gap-y-8 md:pt-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]"
      data-phase={state.phase}
    >
      <div>{children}</div>
      {/* On a phone the two entries stand above the field, so that the answer comes where the visitor is looking. */}
      <div role="group" aria-labelledby="book-title" className="self-start border-2 border-ink bg-panel lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h2 id="book-title" className="bg-ink px-4 py-2 text-note font-bold text-panel sm:px-6 md:py-2.5">{t("book.title")}</h2>
        <Entry name="shared">
          <span className="grid size-10 place-items-center rounded-control border-2 border-dashed border-field text-heading text-muted md:size-18 md:text-figure">?</span>
        </Entry>
        {(credited.length > 0 ? credited : [null]).map((found, i) => (
          <Entry key={i} name="own" again={i > 0} amount={found?.amount} found={found}>
            <mark className={`bg-id px-2 font-mono text-on-id break-all md:py-1 ${(found?.id ?? typed).length > 9 ? "text-body md:text-lead" : "text-heading md:text-figure"}`}>
              {found?.id ?? (customerNumber(sent && running ? sent : typed)?.toString() || "?")}
            </mark>
          </Entry>
        ))}
      </div>
      {enabled && (
        <div className="lg:col-start-1">
          <form onSubmit={submit} noValidate>
            <label htmlFor="run-number" className="block text-note font-bold">{t("book.number")}</label>
            <div className="mt-1 flex gap-3">
              <input
                id="run-number"
                value={typed}
                onChange={({ target }) => {
                  setTyped(target.value);
                  setWrong(false);
                }}
                inputMode="numeric"
                autoComplete="off"
                maxLength={20}
                disabled={running}
                aria-invalid={wrong}
                aria-describedby="run-status"
                className="h-12 min-w-0 flex-1 rounded-control border border-field bg-panel px-3 font-mono text-body text-ink aria-invalid:border-no sm:max-w-56"
              />
              <button type="submit" disabled={running} className="h-12 shrink-0 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted">
                {t(running ? "run.working" : "book.pay")}
              </button>
            </div>
            <p id="run-status" role="status" className={`mt-2 max-w-measure text-note font-bold md:mt-3 ${wrong ? "text-no" : ""}`}>
              {wrong ? t("answer.failure.invalid_id") : state.phase === "idle" ? t("book.time") : runMessage(state, TEXTS, order)}
            </p>
            <p className="mt-1 max-w-measure text-note text-muted">{t("book.label")}</p>
          </form>
          {state.phase !== "idle" && state.phase !== "limited" && (
            <details className="mt-3" open={state.phase === "recorded"}>
              <summary className="flex min-h-touch cursor-pointer items-center font-bold underline">{t("book.steps")}</summary>
              <RunSteps
                texts={TEXTS}
                order={order}
                recorded={recorded}
                outcome={(found, saved) => outcome(found, saved ? recorded.refusedOn : null)}
                signs={{ refused: "rejects", credited1: "tags_id", credited2: "tags_id" }}
                state={state}
              />
            </details>
          )}
        </div>
      )}
    </section>
  );
}

interface EntryProps {
  /** Everyone pays one address, or each customer an address of their own. */
  name: "shared" | "own";
  /** One more payment to the address of the entry above. */
  again?: boolean;
  amount?: string | undefined;
  found?: Extract<DepositStep, { step: "credited" }> | null;
  children: ReactNode;
}

/** One payment as the recipient sees it: the money, and who it is from. */
function Entry({ name, again = false, amount = "250000000", found = null, children }: EntryProps) {
  return (
    <div data-entry={name} data-paid={found !== null} className="flex gap-3 border-t-2 border-ink px-4 py-3 sm:gap-4 sm:px-6 md:py-5">
      <span className={name === "own" ? "text-yes" : "text-field"}><Sign verdict={name === "own" ? "tags_id" : "plain"} className="mt-0.5 size-6" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t(again ? "book.ownAgain" : `book.${name}`)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 md:mt-2 md:gap-y-2">
          <span className="text-note">{t("book.from", { amount: whole(amount) })}</span>
          {children}
        </p>
        <p className={`text-note text-muted md:mt-2 ${found ? "" : "max-md:hidden"}`}>
          {found ? <>{t("book.paid")} <TransactionLink hash={found.tx} /></> : t(`book.${name}Note`)}
        </p>
      </div>
    </div>
  );
}

function outcome(found: DepositStep, refusedOn: string | null) {
  switch (found.step) {
    case "funded":
      return (
        <>
          <p>{t("run.deposit.fundedNote", { amount: whole(found.amount) })}</p>
          <p className="mt-1 font-mono text-small break-all text-ink"><MuxedAddress>{found.to}</MuxedAddress></p>
        </>
      );
    case "refused": {
      const ledger = String(found.ledger);
      return (
        <p>
          <code className="font-bold text-no wrap-anywhere">{found.error}</code>
          <span className="block">
            {refusedOn === null ? t("run.refusedNote", { ledger }) : t("run.deposit.refusedEarlier", { ledger, date: refusedOn })}
          </span>
        </p>
      );
    }
    case "address":
      return (
        <>
          <p>{t("run.deposit.addressNote")}</p>
          <p className="mt-1 text-ink">
            <a href={explorerUrl("testnet", "contract", found.deposit)} className="font-mono text-small break-all underline">{found.deposit}</a>
          </p>
        </>
      );
    case "paid":
      return (
        <p className="-mb-2.5 sm:-mt-2.5">
          {t("run.deposit.paidNote", { amount: whole(found.amount) })} <TransactionLink hash={found.tx} />
        </p>
      );
    case "credited":
      return (
        <>
          <p>{t("run.deposit.creditedNote", { amount: whole(found.amount) })} <Id>{found.id}</Id></p>
          <p className="-mb-2.5">{t("run.deposit.fee", { fee: xlm(found.fee) })} <TransactionLink hash={found.tx} /></p>
        </>
      );
  }
}

/** "50719" stroops are "0.0050719" XLM. */
function xlm(stroops: string): string {
  const digits = stroops.padStart(XLM_DECIMALS + 1, "0");
  return `${digits.slice(0, -XLM_DECIMALS)}.${digits.slice(-XLM_DECIMALS)}`;
}
