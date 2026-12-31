import { mentions } from "@/lib/atlas";
import { site } from "@/lib/site";
import { t } from "@/lib/text";
import { Fold } from "./fold";
import { LeftOut } from "./wallet-note";

const LINK = "inline-flex min-h-touch items-center underline";

/** One reader a row, with the one thing to do. */
const READERS = [
  { reader: "exchange", href: "#atlas" },
  { reader: "wallet", href: "/api" },
  { reader: "token", href: "/fix", command: true },
  { reader: "vault", href: "#run" },
];

export function WhoSection() {
  return (
    <section id="who" aria-labelledby="who-title" className="mt-section scroll-mt-4">
      <h2 id="who-title" className="text-heading">{t("who.title")}</h2>
      <p className="mt-3 max-w-measure" data-testid="platform">
        {site.platform.text} {t("supply.platform")} <a href={site.platform.url} className="underline">{t("supply.source")}</a>
      </p>
      <ul className="mt-5 md:mt-6 md:border-b md:border-rule">
        {READERS.map(({ reader, href, command }) => (
          <li key={reader} className="max-md:-mt-px md:border-t md:border-rule md:py-4">
            <Fold
              title={t(`who.${reader}`)}
              wideTitle
              className="gap-x-10 md:grid md:grid-cols-[14rem_minmax(0,1fr)_15rem]"
              bodyClassName="md:contents"
            >
              <div className="max-w-measure">
                <p>{t(`who.${reader}Do`)}</p>
                {command && <code className="mt-2 block font-mono text-small break-words">{t(`who.${reader}Command`)}</code>}
              </div>
              <p className="text-note md:-mt-2.5">
                <a href={href} className={LINK}>{t(`who.${reader}Link`)}</a>
              </p>
            </Fold>
          </li>
        ))}
      </ul>
      <Fold title={t("who.others")} className="-mt-px md:mt-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-14">
          <LeftOut />
          <Mentions />
        </div>
      </Fold>
    </section>
  );
}

function Mentions() {
  const { quote } = site;
  return (
    <div data-testid="mentions">
      <h3 className="text-lead">{t("who.mentions")}</h3>
      <p className="mt-3">{t("who.mentionsLead", { date: mentions.generated_at.slice(0, 10), since: mentions.since })}</p>
      <ul className="mt-1 grid">
        {mentions.searches.map(({ term, url, total_count }) => (
          <li key={term}>
            <a href={url} className="flex min-h-touch items-center gap-3 py-1.5">
              <b className="tabular text-lead">{total_count.toLocaleString(site.locale)}</b>
              <span className="underline">{t("who.mentionsRow", { term, with: mentions.with })}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-note text-muted">{t("who.mentionsNote")}</p>
      <figure className="mt-6">
        <blockquote cite={quote.url} className="font-bold">“{quote.text.replaceAll("`", "")}”</blockquote>
        <figcaption className="mt-1 text-note">
          <a href={quote.url} className="underline">{t("who.quoteBy", { project: quote.project })}</a>
        </figcaption>
      </figure>
    </div>
  );
}
