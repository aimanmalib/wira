import { summarizeBuilds } from "@wira/core";
import settings from "../../../wira.config.json" with { type: "json" };
import { Anatomy } from "@/components/anatomy";
import { AtlasBrowser } from "@/components/atlas-browser";
import { AtlasTable, Legend, PassedOver, TokenRow } from "@/components/atlas-table";
import { AtlasViews } from "@/components/atlas-views";
import { BuildTable } from "@/components/build-table";
import { CheckPanel } from "@/components/check-panel";
import { DemandSection } from "@/components/demand-section";
import { FilmSection } from "@/components/film-section";
import { RouterRun } from "@/components/router-run";
import { RouterSection } from "@/components/router-section";
import { Tally } from "@/components/tally";
import { WhoSection } from "@/components/who-section";
import { Wired } from "@/components/wired";
import { atlas, buildsFinding, examples, headline, rows, tally, utc } from "@/lib/atlas";
import { entryOf } from "@/lib/atlas-filter";
import { recordedRun } from "@/lib/recorded-run";
import { site } from "@/lib/site";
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
      <div className="grid grid-cols-1 gap-x-14 gap-y-4 pt-2 pb-10 md:pt-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-y-7">
        <div>
          <h1 className="text-title">{title}</h1>
          <Tally groups={groups} />
        </div>
        <div id="check" className="scroll-mt-4 lg:row-span-2">
          <CheckPanel
            featured={rows(atlas, [site.featured])[0]!}
            probeId={atlas.probe.id}
            examples={examples(atlas, site.examples)}
            cacheMinutes={settings.web.cacheMs / MINUTE_MS}
          />
        </div>
        <div className="max-w-measure">
          <p>
            {t("headline.why")} <a href={site.guide} className="underline">{t("headline.guide")}</a>
          </p>
          <p className="mt-1">
            <a href="#film" className="inline-flex min-h-touch items-center font-bold underline">{t("film.link", { seconds: site.film.seconds })}</a>
          </p>
          <p className="mt-1 text-note text-muted" data-testid="measured">
            {[t("headline.measured", { span, ledger: String(atlas.ledger), date: utc(atlas.generated_at) }), split, ...notes].join(" ")}
          </p>
        </div>
      </div>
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
        <AtlasViews
          byToken={
            <AtlasBrowser
              rows={rows(atlas, sample.custom).map((record) => ({ ...entryOf(record), row: <TokenRow key={record.contract} record={record} /> }))}
              label={t("atlas.title")}
              smallBelow={window.small_below}
            />
          }
          byBuild={<BuildTable summary={builds} />}
        />
        <p className="mt-4 max-w-measure text-note text-muted">{t("atlas.note")}</p>
        <PassedOver contracts={sample.not_tokens} />
        <Legend />
        <h3 className="mt-12 text-lead">{t("atlas.sacTitle")}</h3>
        <p className="mt-2 max-w-measure text-note text-muted">{t("atlas.sacLead")}</p>
        <div className="mt-4"><AtlasTable records={rows(atlas, sample.sac)} label={t("atlas.sacTitle")} /></div>
        <p className="mt-4 flex flex-wrap gap-x-6 text-note">
          <a href="/api/atlas.json" className="inline-flex min-h-touch items-center underline">{t("atlas.download")}</a>
          <a href={`${site.repo}/blob/main/docs/decisions/0009-token-census.md`} className="inline-flex min-h-touch items-center underline">
            {t("atlas.method")}
          </a>
        </p>
      </section>

      {settings.routerDemo.enabled && <RouterRun recorded={recordedRun()} />}
      <WhoSection />
      <DemandSection />
      <RouterSection />
      <Wired date={atlas.generated_at.slice(0, 10)} />
    </main>
  );
}
