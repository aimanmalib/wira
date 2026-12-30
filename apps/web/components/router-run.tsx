"use client";

import type { DemoStep } from "@wira/core/router-demo";
import type { RecordedRun } from "@/lib/recorded-run";
import { t } from "@/lib/text";
import { DemoRun, TransactionLink, whole } from "./demo-run";
import { Id, MuxedAddress } from "./id";

const ORDER = ["funded", "refused", "routed", "event"];

export function RouterRun({ recorded }: { recorded: RecordedRun<DemoStep> }) {
  return (
    <DemoRun
      id="run-router"
      endpoint="/api/demo/router"
      texts="run.router"
      order={ORDER}
      recorded={recorded}
      outcome={outcome}
      signs={{ refused: "rejects", event: "tags_id" }}
    />
  );
}

function outcome(found: DemoStep) {
  switch (found.step) {
    case "funded":
      return (
        <>
          <p>{t("run.router.fundedNote", { amount: whole(found.amount) })}</p>
          <p className="mt-1 font-mono text-small break-all text-ink"><MuxedAddress>{found.to}</MuxedAddress></p>
        </>
      );
    case "refused":
      return (
        <p>
          <code className="font-bold text-no wrap-anywhere">{found.error}</code>
          <span className="block">{t("run.refusedNote", { ledger: String(found.ledger) })}</span>
        </p>
      );
    case "routed":
      return <p className="-mb-2.5 sm:-mt-2.5">{t("run.router.routedNote")} <TransactionLink hash={found.tx} /></p>;
    case "event":
      return <p>{t("run.router.eventNote", { amount: whole(found.amount) })} <Id>{found.id}</Id></p>;
  }
}
