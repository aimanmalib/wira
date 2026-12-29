import { mentions } from "@/lib/atlas";
import { site } from "@/lib/site";
import { t } from "@/lib/text";

const LINK = "inline-flex min-h-touch items-center underline";

/** One reader a row, with the one thing to do. */
const READERS = [
  { reader: "exchange", href: "#atlas" },
  { reader: "wallet", href: "#check" },
  { reader: "token", href: `${site.repo}/blob/main/docs/method.md`, command: true },
  { reader: "vault", href: "#router" },
];

export function WhoSection() {
  return (
    <section id="who" aria-labelledby="who-title" className="mt-section scroll-mt-4">
      <h2 id="who-title" className="text-heading">{t("who.title")}</h2>
      <ul className="mt-6 border-b border-rule">
        {READERS.map(({ reader, href, command }) => (
          <li key={reader} className="grid gap-x-10 gap-y-1 border-t border-rule py-4 md:grid-cols-[14rem_minmax(0,1fr)_15rem]">
            <h3>{t(`who.${reader}`)}</h3>
            <div className="max-w-measure">
              <p>{t(`who.${reader}Do`)}</p>
              {command && <code className="mt-2 block font-mono text-small break-words">{t(`who.${reader}Command`)}</code>}
            </div>
            <p className="text-note md:-mt-2.5">
              <a href={href} className={LINK}>{t(`who.${reader}Link`)}</a>
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-14">
        <Issues />
        <Mentions />
      </div>
    </section>
  );
}

function Issues() {
  return (
    <div>
      <h3 className="text-lead">{t("who.issues")}</h3>
      <ul className="mt-3 grid gap-3">
        {site.issues.map(({ project, title, url }) => (
          <li key={url}>
            <b className="block text-note">{project}</b>
            <a href={url} className="underline">{title}</a>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-note text-muted">{t("who.issuesNote")}</p>
    </div>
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
