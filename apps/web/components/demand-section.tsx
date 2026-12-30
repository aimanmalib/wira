import { taggedShare } from "@wira/core";
import { demand, utc } from "@/lib/atlas";
import { site } from "@/lib/site";
import { t } from "@/lib/text";
import { Fold } from "./fold";

/** The filled part of a bar has the colour of the id: it is the share of transfers that say whose they are. */
export function DemandSection() {
  return (
    <section id="demand" aria-labelledby="demand-title" className="mt-section scroll-mt-4">
      <Fold title={t("demand.title")} as="h2" size="text-heading" titleId="demand-title" wideTitle>
        <p className="md:mt-3 max-w-measure">{t("demand.lead")}</p>
        <ul className="mt-6 grid gap-8 md:grid-cols-2 md:gap-14">
          {demand.assets.map((asset) => (
            <li key={asset.contract}>
              <p className="flex items-baseline justify-between gap-4 font-bold">
                <span>{t("demand.row", { tagged: asset.tagged, transfers: asset.transfers, code: asset.code })}</span>
                <span className="tabular">{taggedShare(asset)}%</span>
              </p>
              <div data-meter aria-hidden="true" className="mt-2 h-4 border border-ink bg-panel">
                <div className="h-full border-r border-ink bg-id" style={{ width: `${(asset.tagged / asset.transfers) * 100}%` }} />
              </div>
              <p className="mt-2 text-note text-muted">{t("demand.kinds", asset.kinds)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-measure text-note text-muted">
          {t("demand.measured", { ledger: String(demand.to_ledger), date: utc(demand.generated_at) })}
        </p>
        <p className="text-note">
          <a href={`${site.repo}/blob/main/docs/demand.md`} className="inline-flex min-h-touch items-center underline">{t("demand.method")}</a>
        </p>
      </Fold>
    </section>
  );
}
