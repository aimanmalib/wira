import { site } from "@/lib/site";
import { t } from "@/lib/text";
import { Film } from "./film";

export function FilmSection() {
  const { id, seconds, watch, player } = site.film;
  return (
    <section
      id="film"
      aria-labelledby="film-title"
      className="mt-12 grid scroll-mt-4 grid-cols-1 gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"
    >
      <div>
        <h2 id="film-title" className="text-heading">{t("film.title")}</h2>
        <p className="mt-3 max-w-measure">{t("film.lead")}</p>
        <p className="mt-3 max-w-measure text-note text-muted">{t("film.note")}</p>
        <p className="mt-3 max-w-measure text-note text-muted">{t("film.source")}</p>
        <a href={`${watch}${id}`} className="mt-1 inline-flex min-h-touch items-center text-note underline">{t("film.watch")}</a>
      </div>
      <Film id={id} player={player} play={t("film.play", { seconds })} title={t("film.frame")} />
    </section>
  );
}
