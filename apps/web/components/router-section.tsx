import type { ReactNode } from "react";
import deployments from "../../../deployments/testnet.json" with { type: "json" };
import { shortAddress } from "@/lib/address";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import { Fold } from "./fold";
import { Id } from "./id";
import { Sign } from "./sign";

const { demo, router, deposit_factory, sample_token, receiver } = deployments;
const CONTRACTS = [
  { name: "router.routerId", ...router },
  { name: "router.factoryId", ...deposit_factory },
  { name: "router.sampleId", ...sample_token },
  { name: "router.receiverId", ...receiver },
];

/** `children` is the run on testnet. A phone folds it with the rest. */
export function RouterSection({ children }: { children: ReactNode }) {
  return (
    <section id="router" aria-labelledby="router-title" className="mt-section scroll-mt-4">
      <Fold title={t("router.title")} as="h2" size="text-heading" titleId="router-title" wideTitle>
        <p className="mb-5 max-w-measure text-lead md:mt-3 md:mb-8">{t("router.lead")}</p>
        <Flow />
        <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <div>
            <h3 className="text-lead">{t("router.trustTitle")}</h3>
            <ul className="mt-4 grid gap-3 text-body">
              {["trustHold", "trustAdmin", "trustAmount", "trustReader"].map((key) => (
                <li key={key} className="border-t border-rule pt-3">{t(`router.${key}`)}</li>
              ))}
            </ul>
          </div>
          <Demo />
        </div>
        <h3 className="mt-12 text-lead">{t("router.contractsTitle")}</h3>
        <dl className="mt-4 grid text-note md:grid-cols-[auto_minmax(0,1fr)]">
          {CONTRACTS.map(({ name, contract }) => (
            <div key={contract} className="border-t border-rule py-3 md:contents">
              <dt className="text-muted md:border-t md:border-rule md:py-3 md:pr-6">{t(name)}</dt>
              <dd className="md:border-t md:border-rule md:py-3">
                <a href={explorerUrl("testnet", "contract", contract)} className="font-mono break-all underline">{contract}</a>
              </dd>
            </div>
          ))}
        </dl>
        {children}
      </Fold>
    </section>
  );
}

/** Payer to receiver is one straight line: the router stands beside the money, not in its way. */
function Flow() {
  return (
    <figure className="border border-ink bg-panel p-5 md:p-7">
      <figcaption className="text-note font-bold">{t("router.flow")}</figcaption>
      <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] md:gap-x-5">
        <Party name={t("router.payer")} note={t("router.payerNote")} />
        <Arrow />
        <Party name={t("router.receiver")} note={t("router.receiverNote")} />
        <p className="border-l-2 border-dashed border-ink py-1 pl-4 text-note md:col-start-2">
          <b className="block">{t("router.contract")}</b>
          <span className="text-muted">{t("router.contractNote")}</span>
        </p>
        <p className="border-l-2 border-dashed border-ink py-1 pl-4 text-note">
          <b className="block">{t("router.event")} <Id>{demo.id}</Id></b>
          <span className="text-muted">{t("router.eventNote")}</span>
        </p>
      </div>
    </figure>
  );
}

function Party({ name, note }: { name: string; note: string }) {
  return (
    <p className="bg-ink px-4 py-3 text-note text-panel">
      <b className="block text-body">{name}</b>
      {note}
    </p>
  );
}

function Arrow() {
  return (
    <>
      <svg viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true" className="h-6 w-full self-center stroke-ink stroke-2 max-md:hidden">
        <path d="M0 12h198" vectorEffect="non-scaling-stroke" />
        <path d="m190 5 8 7-8 7" className="fill-none" vectorEffect="non-scaling-stroke" />
      </svg>
      <svg viewBox="0 0 24 32" aria-hidden="true" className="h-8 w-6 justify-self-center fill-none stroke-ink stroke-2 md:hidden">
        <path d="M12 0v30m-7-8 7 8 7-8" />
      </svg>
    </>
  );
}

function Demo() {
  return (
    <div>
      <h3 className="text-lead">{t("router.demoTitle")}</h3>
      <p className="mt-2 text-note">{t("router.demoLead")} <Id>{demo.id}</Id></p>
      <ol className="mt-4 grid border border-ink bg-panel text-note">
        <Step sign={<Sign verdict="rejects" />} tone="text-no" title={t("router.demoRefused")}>
          {t("router.demoRefusedNote", { ledger: String(demo.rejected_simulation.ledger) })}{" "}
          <code className="text-small wrap-anywhere">{demo.rejected_simulation.muxed.error}</code>
        </Step>
        <Step sign={<Sign verdict="tags_id" />} tone="text-yes" title={t("router.demoRouted")}>
          <Transaction hash={demo.router_pay_tx} />
        </Step>
        <Step sign={<Sign verdict="tags_id" />} tone="text-yes" title={t("router.demoDirect")}>
          <Transaction hash={demo.sac_pay_tx} />
        </Step>
      </ol>
    </div>
  );
}

function Step({ sign, tone, title, children }: { sign: ReactNode; tone: string; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 border-rule px-4 py-3.5 not-last:border-b">
      <span className={tone}>{sign}</span>
      <div className="min-w-0 pt-0.5">
        <p className="font-bold">{title}</p>
        <div className="text-muted">{children}</div>
      </div>
    </li>
  );
}

function Transaction({ hash }: { hash: string }) {
  return (
    <a href={explorerUrl("testnet", "tx", hash)} className="inline-flex min-h-touch flex-wrap items-center gap-x-2 text-ink underline">
      {t("router.transaction")} <code className="text-small">{shortAddress(hash)}</code>
    </a>
  );
}
