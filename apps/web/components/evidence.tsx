import type { ReactNode } from "react";
import type { PaidPair, TokenRecord } from "@wira/core";
import type { Basis, Verdict } from "@wira/core/classify";
import { printable } from "@wira/core/printable";
import { muxedIdOf, type SimulationOutcome } from "@wira/core/simulate";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import { CopyCommand } from "./copy-command";
import { Id } from "./id";
import { VerdictLabel } from "./verdict";

/** Everything behind one row: the two pairs of simulations, what the contract declares, and how to repeat it. The caller can add facts. */
export function Evidence({ record, children }: { record: TokenRecord; children?: ReactNode }) {
  const { verdict, basis, dynamic } = record;
  return (
    <div className="@container grid grid-cols-1 gap-6">
      <div className="grid grid-cols-1 gap-6 @2xl:grid-cols-2">
        <Destination title={t("evidence.toW")} verdict={verdict.w} basis={basis.w} pair={dynamic.contract_dest} />
        <Destination title={t("evidence.toM")} verdict={verdict.m} basis={basis.m} pair={dynamic.account_dest} />
      </div>
      <Facts record={record}>{children}</Facts>
      <div className="grid gap-2">
        <p className="text-note font-bold">{t("evidence.repeat")}</p>
        <CopyCommand command={record.reproduce} />
      </div>
    </div>
  );
}

/** What was measured, from where and when. The caller can add facts of its own. */
export function Facts({ record, children }: { record: TokenRecord; children?: ReactNode }) {
  const { dynamic: { holder }, label, notes } = record;
  return (
    <dl className="grid gap-x-6 gap-y-3 text-note @2xl:grid-cols-[auto_minmax(0,1fr)]">
      <Fact name={t("evidence.contract")}>
        <code className="break-all">{record.contract}</code>{" "}
        <a href={explorerUrl("public", "contract", record.contract)} className="whitespace-nowrap underline">
          {t("evidence.explorer")}
        </a>
      </Fact>
      <Fact name={t("evidence.spec")}>{declared(record)}</Fact>
      <Fact name={t("evidence.payer")}>
        {holder === null ? t("evidence.payerNone") : <code className="break-all">{holder}</code>}
      </Fact>
      <Fact name={t("evidence.ledger")}>
        <span className="tabular">{record.ledger}</span>
      </Fact>
      {label && (
        <Fact name={t("evidence.project")}>
          <a href={label.url} rel="nofollow" className="underline">{label.project}</a>
        </Fact>
      )}
      {notes.length > 0 && (
        <Fact name={t("evidence.notes")}>
          {notes.map((note) => (
            <p key={note} className="max-w-measure wrap-anywhere">{printable(note)}</p>
          ))}
        </Fact>
      )}
      {children}
    </dl>
  );
}

function Destination({ title, verdict, basis, pair }: { title: string; verdict: Verdict; basis: Basis; pair: PaidPair | null }) {
  return (
    <section>
      <h4 className="text-note font-bold">{title}</h4>
      <p className="mt-2 text-note"><VerdictLabel verdict={verdict} basis={basis} /></p>
      {pair === null ? (
        <p className="mt-3 text-note text-muted">{t("evidence.notSimulated")}</p>
      ) : (
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] border-t border-rule text-note">
          <Outcome name={t("evidence.recipient")}><code className="text-small break-all">{pair.to}</code></Outcome>
          <Outcome name={t("evidence.plain")}>{outcome(pair.control, false)}</Outcome>
          <Outcome name={t("evidence.muxed")}>{outcome(pair.muxed, true)}</Outcome>
        </dl>
      )}
    </section>
  );
}

function outcome({ ok, error, event_data }: SimulationOutcome, muxed: boolean): ReactNode {
  if (!ok) return <>{t("evidence.fails")} <code className="text-small wrap-anywhere">{printable(error ?? "")}</code></>;
  if (!muxed) return t("evidence.works");
  const id = muxedIdOf(event_data);
  return id === null ? t("evidence.worksWithoutId") : <>{t("evidence.worksWithId")} <Id>{printable(id)}</Id></>;
}

function declared({ static: spec }: TokenRecord): ReactNode {
  if (spec === null) return t("evidence.specNone");
  if (spec.to_type === null) return t("evidence.specMissing");
  return <code className="wrap-anywhere">{`transfer(${spec.transfer_params.join(", ")})`}</code>;
}

function Outcome({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="border-b border-rule py-2 pr-4 text-muted">{name}</dt>
      <dd className="min-w-0 border-b border-rule py-2">{children}</dd>
    </>
  );
}

export function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="@2xl:contents">
      <dt className="text-muted">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
