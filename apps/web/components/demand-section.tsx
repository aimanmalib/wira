import { namedShare, totalPaid } from "@wira/core";
import { customTags, exchanges } from "@/lib/atlas";
import { repositoryFile } from "@/lib/site";
import { t } from "@/lib/text";

/** The filled part of a bar has the colour of the id: it is the share of payments that say whose they are. */
export function DemandSection() {
  const paid = totalPaid(exchanges.addresses);
  const bars = [
    { name: "exchanges", tagged: paid.memo + paid.muxed, payments: paid.received, count: exchanges.addresses.length, share: namedShare(paid) },
    { name: "custom", tagged: customTags.tagged, payments: customTags.transfers, count: customTags.tokens.length, share: Math.round((customTags.tagged / customTags.transfers) * 1000) / 10 },
  ];
  return (
    <section id="demand" aria-labelledby="demand-title" className="mt-section scroll-mt-4">
      <h2 id="demand-title" className="max-w-measure text-heading">{t("demand.title")}</h2>
      <ul className="mt-5 grid gap-x-14 gap-y-5 md:grid-cols-2">
        {bars.map(({ name, tagged, payments, count, share }) => (
          <li key={name} data-bar={name} className="flex flex-col justify-end">
            <p className="flex items-end justify-between gap-4">
              <span>{t(`demand.${name}`, { tagged, payments, count })}</span>
              <b className="tabular text-lead">{share}%</b>
            </p>
            <div data-meter aria-hidden="true" className="mt-2 h-4 border border-ink bg-panel">
              {tagged > 0 && <div className="h-full border-r border-ink bg-id" style={{ width: `${(tagged / payments) * 100}%` }} />}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-measure text-note text-muted">
        {t("demand.note", { date: exchanges.ledger_closed_at.slice(0, 10) })}{" "}
        <a href={repositoryFile("docs/demand.md")} className="underline">{t("demand.method")}</a>
      </p>
    </section>
  );
}
