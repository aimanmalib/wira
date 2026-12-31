import type { ReactNode } from "react";
import { CopyCommand } from "@/components/copy-command";
import { Diff } from "@/components/diff";
import { FontPreload } from "@/components/font-preload";
import { Payments } from "@/components/payments";
import { VerdictLabel } from "@/components/verdict";
import { change, fromWallet, HUNK_NOTES, payment, samples } from "@/lib/fix";
import { pageMetadata } from "@/lib/page-metadata";
import { explorerUrl, repositoryFile, site } from "@/lib/site";
import { t } from "@/lib/text";
import { wallet } from "@/lib/wallet";

export const dynamic = "force-static";
export const metadata = pageMetadata("/fix", t("fix.metaTitle"), t("fix.metaDescription"));

const LINK = "inline-flex min-h-touch items-center underline";
const CALLERS = ["plain", "muxed", "indexer", "payer", "balances", "clients"];
const LIMITS = ["audit", "decision", "fixed", "indexers", "reset"];
const AFTER_BUILD = "fixtures/own-wasm/sample_muxed_token.wasm";
const FAIL_ON = "--fail-on rejects,rejects_static,drops_id";

export default function FixPage() {
  const [before, after] = samples;
  return (
    <main id="main" className="mx-auto max-w-page px-4 sm:px-8">
      <FontPreload />
      <h1 className="pt-6 text-title md:pt-10">{t("fix.title")}</h1>
      <p className="mt-5 max-w-measure text-lead">{t("fix.lead")}</p>
      <p className="mt-3 max-w-measure">{t("fix.choice")}</p>

      <div className="mt-10 grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-2">
        {samples.map((sample) => <Sample key={sample.name} {...sample} />)}
      </div>
      <p className="mt-6 max-w-measure text-note">
        {t("fix.paid")} <a href={explorerUrl("testnet", "tx", payment)} className="underline">{t("fix.paidLink")}</a>
      </p>
      <p className="mt-2 max-w-measure text-note">
        {t("fix.wallet", { wallet: wallet.name, version: wallet.version, id: fromWallet.id })}{" "}
        <a href={explorerUrl("testnet", "tx", fromWallet.tx)} className="underline">{t("fix.walletLink")}</a>
      </p>

      <Section id="change" title={t("fix.change")} lead={t("fix.changeLead")}>
        <ol className="mt-8 grid gap-8">
          {change().map((hunk, at) => (
            <li key={hunk.after} className="grid grid-cols-1 gap-y-3">
              <p className="max-w-measure">{t(`fix.hunk.${HUNK_NOTES[at]}`)}</p>
              {HUNK_NOTES[at] === "signature" && (
                <p className="max-w-measure">
                  <b>{t("fix.nameRule", { wallet: wallet.name, parameter: wallet.parameter })}</b>{" "}
                  <a href={wallet.sources.nameRule} className="underline">{t("fix.nameRuleLink")}</a>
                </p>
              )}
              <Diff hunk={hunk} label={t("fix.hunkLabel", { line: hunk.after })} />
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-measure">{t("fix.drops")}</p>
        <p className="mt-3 max-w-measure">{t("fix.other")}</p>
      </Section>

      <Section id="callers" title={t("fix.callers")}>
        <dl className="mt-6 border-b border-rule">
          {CALLERS.map((caller) => (
            <div key={caller} className="grid gap-x-10 gap-y-1 border-t border-rule py-4 md:grid-cols-[17rem_minmax(0,1fr)]">
              <dt className="font-bold">{t(`fix.caller.${caller}`)}</dt>
              <dd className="max-w-measure">{t(`fix.callerDo.${caller}`)}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="test" title={t("fix.test")} lead={t("fix.testLead")}>
        <ol className="mt-6 grid gap-8 border-t border-rule pt-6">
          <Step title={t("fix.measure")} text={t("fix.measureDo")} command={`${before.saved.record.reproduce} ${FAIL_ON}`} />
          <Step title={t("fix.unit")} text={t("fix.unitDo")} command="cd contracts && cargo test --locked -p sample-muxed-token" />
          <Step title={t("fix.build")} text={t("fix.buildDo")} command={`./wira check --wasm ${AFTER_BUILD}`} />
          <Step title={t("fix.testnet")} text={t("fix.testnetDo")} command={`${after.saved.record.reproduce} ${FAIL_ON}`} />
          <Step title={t("fix.mainnet")} text={t("fix.mainnetDo")} command={t("who.tokenCommand")} />
        </ol>
      </Section>

      <Section id="limits" title={t("fix.limits")}>
        <ul className="mt-6 grid max-w-measure gap-3">
          {LIMITS.map((limit) => <li key={limit} className="border-t border-rule pt-3">{t(`fix.limit.${limit}`)}</li>)}
        </ul>
        <p className="mt-4 flex flex-wrap gap-x-6 text-note">
          <a href={site.upgradeGuide} className={LINK}>{t("fix.upgradeGuide")}</a>
          <a href={repositoryFile("docs/fix.md")} className={LINK}>{t("fix.docs")}</a>
        </p>
      </Section>
    </main>
  );
}

function Sample({ name, saved: { record, evidence }, source, answers }: (typeof samples)[number]) {
  return (
    <section aria-labelledby={`${name}-title`} data-sample={name}>
      <h2 id={`${name}-title`} className="text-heading">{t(`fix.${name}`)}</h2>
      <p className="mt-2 text-note wrap-anywhere"><code>{`transfer(${record.static!.transfer_params.join(", ")})`}</code></p>
      <Payments record={record} id={evidence.probe.id} />
      <dl className="mt-4 grid grid-cols-2 gap-x-4 text-note">
        <div>
          <dt className="text-muted">{t("evidence.toW")}</dt>
          <dd className="mt-1"><VerdictLabel verdict={record.verdict.w} basis={record.basis.w} /></dd>
        </div>
        <div>
          <dt className="text-muted">{t("evidence.toM")}</dt>
          <dd className="mt-1"><VerdictLabel verdict={record.verdict.m} basis={record.basis.m} /></dd>
        </div>
      </dl>
      <p className="mt-4 text-note text-muted">{t("fix.simulated", { ledger: record.ledger })}</p>
      <p className="mt-1 text-note">
        <a href={explorerUrl("testnet", "contract", record.contract)} className="font-mono break-all underline">{record.contract}</a>
      </p>
      <p className="flex flex-wrap gap-x-6 text-note">
        <a href={repositoryFile(source)} className={LINK}>{t("fix.source")}</a>
        <a href={repositoryFile(answers)} className={LINK}>{t("fix.answers")}</a>
      </p>
    </section>
  );
}

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-section scroll-mt-4">
      <h2 id={`${id}-title`} className="text-heading">{title}</h2>
      {lead && <p className="mt-3 max-w-measure">{lead}</p>}
      {children}
    </section>
  );
}

function Step({ title, text, command }: { title: string; text: string; command: string }) {
  return (
    <li className="grid grid-cols-1 gap-x-10 gap-y-3 md:grid-cols-[17rem_minmax(0,1fr)]">
      <h3>{title}</h3>
      <div>
        <p className="mb-3 max-w-measure">{text}</p>
        <CopyCommand command={command} />
      </div>
    </li>
  );
}
