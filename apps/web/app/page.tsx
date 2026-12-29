import { summarizeBuilds } from "@wira/core";
import settings from "../../../wira.config.json" with { type: "json" };
import { Anatomy } from "@/components/anatomy";
import { AtlasTable, Legend, PassedOver } from "@/components/atlas-table";
import { AtlasViews } from "@/components/atlas-views";
import { BuildTable } from "@/components/build-table";
import { CheckPanel } from "@/components/check-panel";
import { DemandSection } from "@/components/demand-section";
import { RouterRun } from "@/components/router-run";
import { RouterSection } from "@/components/router-section";
import { WhoSection } from "@/components/who-section";
import { Wired } from "@/components/wired";
import { atlas, buildsFinding, examples, headline, rows, utc } from "@/lib/atlas";
import { recordedRun } from "@/lib/recorded-run";
import { site } from "@/lib/site";
import { t } from "@/lib/text";

const MINUTE_MS = 60_000;

export default function Home() {
  const { title, split } = headline(atlas);
  const { window, totals, sample } = atlas;
  const builds = summarizeBuilds(atlas, settings.builds.busiest);
  return (
    <main id="main" className="mx-auto max-w-page px-4 sm:px-8">
      <div className="grid grid-cols-1 gap-x-14 gap-y-8 pt-6 pb-10 md:pt-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <h1 className="text-title">{title}</h1>
          <p className="mt-5 text-lead font-bold">{split}</p>
          <p className="mt-1 text-note text-muted" data-testid="measured">
            {t("headline.measured", { ledger: String(atlas.ledger), date: utc(atlas.generated_at) })}
          </p>
          <p className="mt-5 max-w-measure">
            {t("headline.why")} <a href={site.guide} className="underline">{t("headline.guide")}</a>
          </p>
        </div>
        <div id="check" className="scroll-mt-4">
          <CheckPanel examples={examples(atlas, site.examples)} cacheMinutes={settings.web.cacheMs / MINUTE_MS} />
        </div>
      </div>
      <Anatomy probe={atlas.probe} />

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
          byToken={<AtlasTable records={rows(atlas, sample.custom)} label={t("atlas.title")} />}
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
