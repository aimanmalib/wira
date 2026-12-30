import type { ReactNode } from "react";
import type { PaidPair, TokenRecord } from "@wira/core";
import type { Verdict } from "@wira/core/classify";
import { printable } from "@wira/core/printable";
import { muxedIdOf, type SimulationOutcome } from "@wira/core/simulate";
import { shortAddress } from "@/lib/address";
import { t } from "@/lib/text";
import { Id } from "./id";
import { Sign } from "./sign";

/** The two simulated payments behind a verdict: the same address, without and with an id. */
export function Payments({ record, id }: { record: TokenRecord; id: string }) {
  const { contract_dest, account_dest } = record.dynamic;
  return <PaymentPair pair={contract_dest ?? account_dest} id={id} />;
}

export function PaymentPair({ pair, id }: { pair: PaidPair | null; id: string }) {
  if (!pair) return <p className="mt-3 text-note text-muted">{t("evidence.notSimulated")}</p>;
  return (
    <dl className="mt-3 border-b border-rule text-note">
      <Payment name={t("check.plain")} outcome={pair.control} sign={pair.control.ok ? "plain" : "rejects"}>
        {shortAddress(pair.to)}
      </Payment>
      <Payment name={t("check.muxed")} outcome={pair.muxed} sign={signOf(pair.muxed)} withId>
        {shortAddress(pair.to)} <Id>{id}</Id>
      </Payment>
    </dl>
  );
}

function signOf({ ok, event_data }: SimulationOutcome): Verdict {
  if (!ok) return "rejects";
  return muxedIdOf(event_data) === null ? "drops_id" : "tags_id";
}

interface PaymentProps {
  name: string;
  outcome: SimulationOutcome;
  sign: Verdict | "plain";
  withId?: boolean;
  children: ReactNode;
}

function Payment({ name, outcome: { ok, error, event_data }, sign, withId = false, children }: PaymentProps) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 border-t border-rule py-2.5">
      <div aria-hidden="true" className={`row-span-3 self-start pt-0.5 ${ok ? "text-yes" : "text-no"}`}><Sign verdict={sign} /></div>
      <dt className="col-span-2 font-bold">{name}</dt>
      <dd className="text-muted"><code className="text-small">{children}</code></dd>
      <dd className={`text-lead leading-none font-bold ${ok ? "text-yes" : "text-no"}`}>{t(ok ? "check.succeeds" : "check.fails")}</dd>
      {!ok && <dd className="col-span-2 mt-1"><code className="text-small wrap-anywhere">{printable(error ?? "")}</code></dd>}
      {ok && withId && <dd className="col-span-2 mt-1">{t(muxedIdOf(event_data) === null ? "check.untagged" : "check.tagged")}</dd>}
    </div>
  );
}
