import { summarizeBuilds } from "@wira/core";
import deployments from "../../../deployments/testnet.json" with { type: "json" };
import settings from "../../../wira.config.json" with { type: "json" };
import { AddressPanel } from "@/components/address-panel";
import { Anatomy } from "@/components/anatomy";
import { AtlasBrowser } from "@/components/atlas-browser";
import { AtlasTable, Legend, PassedOver, TokenRow } from "@/components/atlas-table";
import { AtlasViews } from "@/components/atlas-views";
import { BuildTable } from "@/components/build-table";
import { CheckPanel } from "@/components/check-panel";
import { DemandSection } from "@/components/demand-section";
import { DepositRun } from "@/components/deposit-run";
import { FilmSection } from "@/components/film-section";
import { Fold } from "@/components/fold";
import { Reach } from "@/components/reach";
import { RouterRun } from "@/components/router-run";
import { RouterSection } from "@/components/router-section";
import { Tally } from "@/components/tally";
import { WalletNote } from "@/components/wallet-note";
import { WhoSection } from "@/components/who-section";
import { Wired } from "@/components/wired";
import { example, exampleAnswers, reach, routes, wayOf } from "@/lib/answers";
import { atlas, buildsFinding, examples, headline, rows, tally, utc } from "@/lib/atlas";
import { entryOf } from "@/lib/atlas-filter";
import { recordedDeposit, recordedRun } from "@/lib/recorded-run";
import { explorerUrl, repositoryFile, site } from "@/lib/site";
import { t } from "@/lib/text";

const MINUTE_MS = 60_000;

export default function Home() {
  const { title, split } = headline(atlas);
  const { groups, notes } = tally(atlas);
  const { window, totals, sample } = atlas;
  const span = window.to_ledger - window.from_ledger;
  const builds = summarizeBuilds(atlas, settings.builds.busiest);
  return (
    <main id="main" className="mx-auto max-w-page px-4 sm:px-8">
      <div className="grid grid-cols-1 gap-x-14 gap-y-4 pt-2 md:pt-10 md:pb-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-y-8">
        <div>
          <h1 className="text-title">{t("hero.title")}</h1>
          <p className="mt-2 max-w-measure md:mt-5 md:text-lead">
            {t("hero.lead")} <span className="max-md:hidden">{t("hero.count", reach(routes))}</span> {t("hero.pick")}
          </p>
        </div>
        <div className="lg:row-span-2">
          <AddressPanel tokens={exampleAnswers()} picks={site.picks} example={example} twinShown={explorerUrl("testnet", "tx", deployments.twin_demo.pay_tx)} />
        </div>
        <div className="max-lg:mt-4">
          <Reach />
          <p className="mt-3">
            <a href="#film" className="inline-flex min-h-touch items-center font-bold underline">{t("film.link", { seconds: site.film.seconds })}</a>
          </p>
        </div>
      </div>
      {settings.routerDemo.enabled && <DepositRun recorded={recordedDeposit()} />}
      <WalletNote />

      <section id="census" aria-labelledby="census-title" className="mt-section grid scroll-mt-4 grid-cols-1 gap-x-14 md:gap-y-6 md:pb-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <h2 id="census-title" className="text-heading">{title}</h2>
          <Tally groups={groups} />
          <Fold title={t("headline.about")} className="md:mt-6">
            <p className="max-w-measure">
              {t("headline.why")} <a href={site.guide} className="underline">{t("headline.guide")}</a>
            </p>
            <p className="mt-3 max-w-measure text-note text-muted" data-testid="measured">
              {[t("headline.measured", { span, ledger: String(atlas.ledger), date: utc(atlas.generated_at) }), split, ...notes].join(" ")}
            </p>
          </Fold>
        </div>
        <div id="check" className="scroll-mt-4 max-md:-mt-px">
          <Fold title={t("check.fold")} openFor="token">
            <CheckPanel
              featured={rows(atlas, [site.featured])[0]!}
              probeId={atlas.probe.id}
              examples={examples(atlas, site.examples)}
              cacheMinutes={settings.web.cacheMs / MINUTE_MS}
            />
          </Fold>
        </div>
      </section>
      <Anatomy probe={atlas.probe} />
      <FilmSection />

      <section id="atlas" aria-labelledby="atlas-title" className="mt-12 scroll-mt-4">
        <h2 id="atlas-title" className="text-heading">{t("atlas.title")}</h2>
        <p className="mt-3 max-w-measure">
          {t("atlas.lead", {
            from: String(window.from_ledger),
            to: String(window.to_ledger),
            share: totals.share_of_transfers_rejecting,
            small: totals.small_tokens,
            total: totals.custom_tokens,
            below: window.small_below,
          })}
        </p>
        <p className="mt-3 max-w-measure font-bold" data-testid="builds-finding">{buildsFinding(atlas, builds)}</p>
        <p className="mt-3 max-w-measure" data-testid="platform">
          {site.platform.text} {t("supply.platform")} <a href={site.platform.url} className="underline">{t("supply.source")}</a>
        </p>
        <AtlasViews
          byToken={
            <AtlasBrowser
              rows={rows(atlas, sample.custom).map((record) => ({ ...entryOf(record), row: <TokenRow record={record} way={wayOf(record.contract)} /> }))}
              label={t("atlas.title")}
              smallBelow={window.small_below}
              busiest={site.busiestOnPhone}
            />
          }
          byBuild={<BuildTable summary={builds} />}
        />
        <p className="mt-4 max-w-measure text-note text-muted">{t("atlas.note")}</p>
        <Fold title={t("atlas.reading")} className="mt-5 md:mt-3">
          <p className="max-w-measure text-note text-muted">
            {t("supply.note")} <a href={repositoryFile("docs/supply.md")} className="underline">{t("supply.all")}</a>
          </p>
          <p className="mt-3 max-w-measure text-note text-muted">
            {t("way.note")} <a href={repositoryFile("docs/routes.md")} className="underline">{t("way.all")}</a>
          </p>
          <PassedOver contracts={sample.not_tokens} />
          <Legend />
        </Fold>
        <Fold title={t("atlas.sacTitle")} wideTitle size="max-md:text-body md:text-lead" className="-mt-px md:mt-12">
          <p className="md:mt-2 max-w-measure text-note text-muted">{t("atlas.sacLead")}</p>
          <div className="mt-4"><AtlasTable records={rows(atlas, sample.sac)} label={t("atlas.sacTitle")} /></div>
        </Fold>
        <p className="mt-4 flex flex-wrap gap-x-6 text-note">
          <a href="/api/atlas.json" className="inline-flex min-h-touch items-center underline">{t("atlas.download")}</a>
          <a href={`${site.repo}/blob/main/docs/decisions/0009-token-census.md`} className="inline-flex min-h-touch items-center underline">
            {t("atlas.method")}
          </a>
        </p>
      </section>

      <WhoSection />
      <DemandSection />
      <RouterSection />
      {settings.routerDemo.enabled && <RouterRun recorded={recordedRun()} />}
      <Wired date={atlas.generated_at.slice(0, 10)} />
    </main>
  );
}
