import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { ROUTES, type AddressAnswer, type Verdict } from "@wira/core";
import settings from "../../../../wira.config.json" with { type: "json" };
import { CopyCommand } from "@/components/copy-command";
import { FontPreload } from "@/components/font-preload";
import { VerdictLabel } from "@/components/verdict";
import { example as asked } from "@/lib/answers";
import { atlas } from "@/lib/atlas";
import { pageMetadata } from "@/lib/page-metadata";
import { repositoryFile, site } from "@/lib/site";
import { t } from "@/lib/text";
import type { TryFailure } from "@/lib/try-handler";

export const dynamic = "force-static";
export const metadata = pageMetadata("/api", t("api.metaTitle"), t("api.metaDescription"));

const MINUTE_MS = 60_000;
const EXAMPLE = "examples/check-before-send.ts";
const LINK = "inline-flex min-h-touch items-center underline";

const WAYS: AddressAnswer["route"][] = [...ROUTES, "not_measured"];

const VERDICTS: Verdict[] = ["tags_id", "drops_id", "rejects", "rejects_static", "accepts_static", "not_sep41", "unknown"];

const FAILURES: { status: number; codes: TryFailure[]; text: string }[] = [
  { status: 400, codes: ["missing_token", "invalid_address", "account_address", "muxed_address", "unknown_network", "invalid_id"], text: t("api.wrongInput") },
  { status: 404, codes: ["not_found", "no_holder"], text: t("api.notFound") },
  { status: 429, codes: ["rate_limited"], text: t("api.rateLimited") },
  { status: 500, codes: ["failed"], text: t("api.failed") },
  { status: 502, codes: ["unreachable", "timeout"], text: t("api.unreachable") },
];

export default function ApiPage() {
  // Read once, while the site is built.
  const example = readFileSync(`${/* turbopackIgnore: true */ process.cwd()}/../../${EXAMPLE}`, "utf8").trim();
  const { checksPerMinute, cacheMs, timeoutMs } = settings.web;
  return (
    <main id="main" className="mx-auto max-w-page px-4 sm:px-8">
      <FontPreload />
      <h1 className="pt-6 text-title md:pt-10">{t("api.title")}</h1>
      <p className="mt-5 max-w-measure text-lead">{t("api.lead")}</p>

      <div className="mt-10 grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-2">
        <Endpoint
          id="address"
          schema="address"
          title={t("api.address")}
          lead={t("api.addressLead")}
          path={`/api/address?token=${site.picks[0]}&to=${asked.to}&id=${asked.id}`}
        />
        <section aria-labelledby="ways-title">
          <h2 id="ways-title" className="text-body">{t("api.ways")}</h2>
          <dl className="mt-3 border-b border-rule text-note">
            {WAYS.map((way) => (
              <div key={way} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4 border-t border-rule py-2.5">
                <dt><code>{way}</code></dt>
                <dd className="text-muted">{t(`api.way.${way}`)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-note">{t("api.twin")}</p>
        </section>
        <Endpoint id="check" schema="check" title={t("api.check")} lead={t("api.checkLead")} path={`/api/check?token=${atlas.sample.custom[0]}`} />
        <Endpoint id="try" schema="try" title={t("api.try")} lead={t("api.tryLead")} path={`/api/try?token=${site.tryPicks[0]}&id=${site.customer}`} />
        <Endpoint id="atlas" schema="atlas" title={t("api.atlas")} lead={t("api.atlasLead")} path="/api/atlas.json" />
      </div>

      <Section id="example" title={t("api.example")} lead={t("api.exampleLead")}>
        <pre
          tabIndex={0}
          role="region"
          aria-label={t("api.exampleLabel")}
          className="mt-6 overflow-x-auto border border-ink bg-panel p-4 font-mono text-small sm:p-6"
        >
          {example}
        </pre>
        <p className="mt-2 text-note"><a href={repositoryFile(EXAMPLE)} className={LINK}>{t("api.exampleSource")}</a></p>
      </Section>

      <Section id="verdicts" title={t("api.verdicts")} lead={t("api.verdictsLead")}>
        <dl className="mt-6 border-b border-rule">
          {VERDICTS.map((verdict) => (
            <div key={verdict} className="grid gap-x-6 gap-y-1 border-t border-rule py-3.5 md:grid-cols-[11rem_19rem_minmax(0,1fr)]">
              <dt><code className="text-note">{verdict}</code></dt>
              <dd><VerdictLabel verdict={verdict} /></dd>
              <dd className="text-muted">{t(`api.${verdict}`)}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="errors" title={t("api.errors")} lead={t("api.errorsLead")}>
        <dl className="mt-6 border-b border-rule">
          {FAILURES.map(({ status, codes, text }) => (
            <div key={status} className="grid gap-x-6 gap-y-1 border-t border-rule py-3.5 md:grid-cols-[11rem_19rem_minmax(0,1fr)]">
              <dt className="tabular font-bold">{status}</dt>
              <dd className="grid">{codes.map((code) => <code key={code} className="text-note">{code}</code>)}</dd>
              <dd className="text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="limits" title={t("api.limits")}>
        <ul className="mt-6 grid max-w-measure gap-3">
          <li className="border-t border-rule pt-3">{t("api.limitChecks", { checks: checksPerMinute })}</li>
          <li className="border-t border-rule pt-3">{t("api.limitCache", { minutes: cacheMs / MINUTE_MS })}</li>
          <li className="border-t border-rule pt-3">{t("api.limitTime", { seconds: timeoutMs / 1000 })}</li>
          <li className="border-t border-rule pt-3">{t("api.limitVersion")}</li>
        </ul>
        <p className="mt-4 text-note"><a href={repositoryFile("docs/api.md")} className={LINK}>{t("api.docs")}</a></p>
      </Section>
    </main>
  );
}

function Endpoint({ id, title, lead, path, schema }: { id: string; title: string; lead: string; path: string; schema: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-heading">{title}</h2>
      <p className="mt-3 mb-5 max-w-measure">{lead}</p>
      <CopyCommand command={`curl "${site.url}${path}"`} />
      <p className="mt-2 text-note"><a href={repositoryFile(`docs/schema/${schema}.schema.json`)} className={LINK}>{t("api.schemaOf")}</a></p>
    </section>
  );
}

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-section scroll-mt-4">
      <h2 id={`${id}-title`} className="text-heading">{title}</h2>
      {lead && <p className="mt-3 max-w-measure">{lead}</p>}
      {children}
    </section>
  );
}
