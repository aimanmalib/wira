import type { ReactNode } from "react";
import { loadAddressSources } from "@wira/core/address-files";
import settings from "../../../../wira.config.json" with { type: "json" };
import { CopyCommand } from "@/components/copy-command";
import { Id } from "@/components/id";
import { QrCode } from "@/components/qr-code";
import { Sign } from "@/components/sign";
import { WalletPay } from "@/components/wallet-pay";
import { payExample } from "@/lib/answers";
import { pageMetadata } from "@/lib/page-metadata";
import { readPayLink, type PayLink, type PayView } from "@/lib/pay";
import { payPath } from "@/lib/pay-path";
import { site } from "@/lib/site";
import { t } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/pay", t("pay.metaTitle"), t("pay.metaDescription"));

const sources = loadAddressSources(`${/* turbopackIgnore: true */ process.cwd()}/../..`);
const LINK = "inline-flex min-h-touch items-center font-bold underline";
const FIELD = "h-12 w-full min-w-0 rounded-control border border-field bg-panel px-3 font-mono text-body text-ink caret-ink placeholder:text-muted aria-invalid:border-no";

export default async function PayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const view = readPayLink(sources, await searchParams);
  return (
    <main id="main" className="mx-auto max-w-page px-4 sm:px-8">
      {view.state === "ready" ? <Payment {...view} /> : <LinkForm view={view} />}
    </main>
  );
}

type Ready = Extract<PayView, { state: "ready" }>;

function Payment({ link, answer, name, testToken, call }: Ready) {
  const { route, address, reason, twin } = answer;
  const network = settings.networks[link.network as keyof typeof settings.networks];
  const { name: wallet, sources: { release } } = settings.wallet;
  const waits = address === null && (route === "deposit" || route === "router");
  return (
    <>
      <h1 className="pt-6 text-title wrap-anywhere md:pt-10">{t("pay.title")} <Id>{link.id}</Id></h1>
      <div className="mt-6 grid grid-cols-1 gap-x-14 gap-y-10 md:mt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section aria-label={t("pay.who")}>
          <dl className="border-b border-rule">
            <Fact label={t("pay.to")}><code className="break-all">{link.to}</code></Fact>
            <Fact label={t("pay.id")}><Id>{link.id}</Id></Fact>
            <Fact label={t("pay.amount")}>{link.amount === "" ? t("pay.anyAmount") : `${link.amount} ${name}`}</Fact>
            <Fact label={t("pay.token")}>
              <b>{name}</b>
              <code className="block text-small break-all text-muted">{link.token}</code>
            </Fact>
            <Fact label={t("pay.network")}>{t(`pay.${link.network}`)}</Fact>
          </dl>
          <p className="mt-4 max-w-measure text-note font-bold">{t("pay.compare")}</p>
        </section>

        <div className="grid content-start gap-10">
          {address === null ? (
            <section aria-labelledby="none-title" data-pay="none">
              <h2 id="none-title" className="flex items-start gap-2.5 text-heading"><Sign verdict="unknown" className="mt-1 size-6" />{t("pay.none.title")}</h2>
              <p className="mt-3 max-w-measure">{waits ? t("pay.none.notYet") : reason}</p>
              {waits && <a href={payPath({ ...payExample, to: link.to, id: link.id })} className={LINK}>{t("pay.none.try")}</a>}
            </section>
          ) : (
            <section aria-labelledby="send-title" data-pay="address">
              <h2 id="send-title" className="text-heading">{t(route === "direct" ? "pay.direct.title" : "pay.plain.title")}</h2>
              <p className="mt-3 max-w-measure">{t(route === "direct" ? "pay.direct.lead" : "pay.plain.lead", { token: name, kind: address[0]! })}</p>
              <div className="mt-4 flex flex-wrap items-start gap-4">
                <QrCode text={address} />
                <div className="min-w-0 flex-[1_1_16rem]"><CopyCommand command={address} label={t("answer.copy")} /></div>
              </div>
            </section>
          )}
          {call && (
            <section aria-labelledby="wallet-title" className="border-2 border-ink bg-panel p-4 sm:p-6" data-pay="wallet">
              <h2 id="wallet-title" className="text-heading">{t("pay.wallet.title", { wallet })}</h2>
              <p className="mt-3 text-note">{t(call.through === "twin" ? "pay.wallet.twin" : "pay.wallet.token", { wallet })} {t("pay.wallet.only")}</p>
              <WalletPay
                recipient={link.to}
                payment={{ ...call, token: link.token, id: link.id, amount: link.amount }}
                name={name}
                testToken={testToken}
                testAmount={site.pay.testAmount}
                network={{ passphrase: network.passphrase, rpc: network.rpc, config: settings.rpc, signSeconds: site.pay.signSeconds }}
                networkName={t(`pay.wallet.networkName.${link.network}`)}
                wallet={{ name: wallet, url: release }}
              />
              {twin?.contract && call.through === "twin" && (
                <p className="mt-4 border-t border-rule pt-3 text-note text-muted">
                  {t("pay.wallet.twinAt")} <code className="text-small break-all">{twin.contract}</code>. {t("pay.wallet.never")}
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-0.5 border-t border-rule py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <dt className="text-note text-muted">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** The fields of a link. It works without JavaScript, because the browser itself puts them in the address. */
function LinkForm({ view }: { view: Exclude<PayView, Ready> }) {
  const wrong = view.state === "wrong" ? view : null;
  const typed: Partial<PayLink> = wrong?.link ?? {};
  const field = (name: "token" | "to" | "id" | "amount", failure: string, hint = "") => (
    <label className="grid gap-1 text-note">
      {t(`pay.form.${name}`)}
      <input
        name={name}
        defaultValue={typed[name]}
        placeholder={hint}
        autoComplete="off"
        spellCheck={false}
        inputMode={name === "id" ? "numeric" : name === "amount" ? "decimal" : undefined}
        aria-invalid={wrong?.failure === failure}
        aria-describedby={wrong?.failure === failure ? "wrong" : undefined}
        className={FIELD}
      />
    </label>
  );
  return (
    <div className="max-w-measure">
      <h1 className="pt-6 text-title md:pt-10">{t(wrong ? "pay.form.wrong" : "pay.form.title")}</h1>
      {wrong ? (
        <p id="wrong" role="alert" className="mt-5 flex items-start gap-2.5 font-bold text-no">
          <Sign verdict="unknown" /><span>{t(`pay.failure.${wrong.failure}`)} {t("pay.form.fix")}</span>
        </p>
      ) : <p className="mt-5 text-lead">{t("pay.form.lead")}</p>}
      <form action="/pay" className="mt-6 grid gap-4 border-2 border-ink bg-panel p-4 sm:p-6">
        {field("token", "invalid_token", t("pay.form.tokenHint"))}
        {field("to", "invalid_to", t("pay.form.toHint"))}
        <div className="grid gap-4 sm:grid-cols-2">
          {field("id", "invalid_id")}
          {field("amount", "invalid_amount")}
        </div>
        <button type="submit" className="h-12 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted max-sm:w-full sm:justify-self-start">
          {t("pay.form.submit")}
        </button>
      </form>
      <a href={payPath(payExample)} className={`mt-3 ${LINK}`}>{t("pay.form.example")}</a>
    </div>
  );
}
