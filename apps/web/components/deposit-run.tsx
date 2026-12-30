"use client";

import type { DepositStep } from "@wira/core/deposit-demo";
import { explorerUrl } from "@/lib/site";
import type { recordedDeposit } from "@/lib/recorded-run";
import { t } from "@/lib/text";
import { DemoRun, TransactionLink, whole } from "./demo-run";
import { Id, MuxedAddress } from "./id";

/** Stroops in one XLM have this many zeros. */
const XLM_DECIMALS = 7;

/** "paid2" is the second payment to the same address. */
const nameOf = (found: DepositStep) => ("round" in found ? `${found.step}${found.round}` : found.step);

export function DepositRun({ recorded }: { recorded: ReturnType<typeof recordedDeposit> }) {
  return (
    <DemoRun
      id="run"
      endpoint="/api/demo/deposit"
      texts="run.deposit"
      order={recorded.steps.map(nameOf)}
      recorded={recorded}
      outcome={(found, saved) => outcome(found, saved ? recorded.refusedOn : null)}
      signs={{ refused: "rejects", credited1: "tags_id", credited2: "tags_id" }}
    />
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
