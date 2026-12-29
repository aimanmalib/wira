import icon from "@/app/icon.svg";
import { site } from "@/lib/site";
import { t } from "@/lib/text";

const LINK = "inline-flex min-h-touch min-w-touch items-center justify-center underline-offset-4 hover:underline";

export function Mark({ className = "size-7" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the image loader
  return <img src={icon.src} alt="" width={28} height={28} className={className} />;
}

export function Header() {
  return (
    <header className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-x-4 px-4 pt-2 sm:px-8 sm:pt-3">
      <a href="/" aria-label={t("nav.home")} className="inline-flex min-h-touch items-center gap-2.5 text-lead font-bold">
        <Mark />
        {site.name}
      </a>
      <nav aria-label={t("nav.sections")} className="flex flex-wrap gap-x-5 text-note">
        <a href="/#atlas" className={`${LINK} max-sm:hidden`}>{t("nav.atlas")}</a>
        <a href="/#who" className={LINK}>{t("nav.who")}</a>
        <a href="/#router" className={`${LINK} max-sm:hidden`}>{t("nav.router")}</a>
        <a href="/#limits" className={`${LINK} max-sm:hidden`}>{t("nav.limits")}</a>
        <a href="/api" className={LINK}>{t("nav.api")}</a>
        <a href={site.repo} className={LINK}>{t("nav.source")}</a>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-section border-t border-ink">
      <div className="mx-auto grid max-w-page gap-4 px-4 py-8 text-note sm:px-8">
        <p className="max-w-measure">
          {t("footer.disclaimer")} <code className="text-small whitespace-nowrap">./wira check</code>
        </p>
        <p className="max-w-measure text-muted">
          <a href={site.labels} className="underline">{t("footer.labels")}</a>{" "}
          <a href={site.labelsLicense} className="underline">{t("footer.license")}</a>
        </p>
        <p className="text-muted">{t("footer.maker")}</p>
      </div>
    </footer>
  );
}
