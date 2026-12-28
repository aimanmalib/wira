import { t } from "@/lib/text";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-page px-4 py-section sm:px-8">
      <h1 className="text-title">{t("notFound.title")}</h1>
      <p className="mt-4 text-lead">{t("notFound.lead")}</p>
      <a href="/" className="mt-6 inline-flex h-12 items-center rounded-control bg-ink px-5 font-bold text-panel hover:bg-muted">
        {t("notFound.home")}
      </a>
    </main>
  );
}
