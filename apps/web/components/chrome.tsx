import icon from "@/app/icon.svg";
import { site } from "@/lib/site";
import { t } from "@/lib/text";
import { PhoneMenu } from "./phone-menu";
import { ThemeButton } from "./theme-button";

const LINK = "inline-flex min-h-touch min-w-touch items-center justify-center underline-offset-4 hover:underline";

export function Mark({ className = "size-7" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the image loader
  return <img src={icon.src} alt="" width={28} height={28} className={className} />;
}

export function Header() {
  const links = [
    { href: "/#atlas", text: t("nav.atlas") },
    { href: "/#by-build", text: t("nav.builds") },
    { href: "/#who", text: t("nav.who") },
    { href: "/fix", text: t("nav.fix") },
    { href: "/api", text: t("nav.api") },
    { href: "/#limits", text: t("nav.limits") },
    { href: site.repo, text: t("nav.source") },
  ];
  return (
    <header className="relative mx-auto flex max-w-page items-center justify-between gap-x-4 px-4 pt-2 sm:px-8 sm:pt-3">
      <a href="/" aria-label={t("nav.home")} className="inline-flex min-h-touch items-center gap-2.5 text-lead font-bold">
        <Mark />
        {site.name}
      </a>
      <div className="flex items-center gap-x-3 text-note">
        <nav aria-label={t("nav.sections")}>
          <div className="hidden gap-x-4 md:flex lg:gap-x-6">
            {links.map(({ href, text }) => <a key={href} href={href} className={LINK}>{text}</a>)}
          </div>
          <PhoneMenu label={t("nav.menu")} links={links} />
        </nav>
        <ThemeButton />
      </div>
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
