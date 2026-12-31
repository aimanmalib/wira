import type { Metadata } from "next";
import { notFound } from "next/navigation";
import settings from "../../../../../wira.config.json" with { type: "json" };
import { CopyCommand } from "@/components/copy-command";
import { Fact, Facts } from "@/components/evidence";
import { FontPreload } from "@/components/font-preload";
import { Sign } from "@/components/sign";
import { SupplyFacts } from "@/components/supply-facts";
import { TokenMeasurement } from "@/components/token-measurement";
import { TONE } from "@/components/verdict";
import { shortAddress } from "@/lib/address";
import { wayOf } from "@/lib/answers";
import { atlas } from "@/lib/atlas";
import { pageMetadata } from "@/lib/page-metadata";
import { t } from "@/lib/text";
import { displaySymbol, tokenPath } from "@/lib/token-name";
import { badgeMarkdown, sameBuild, tokenLead, tokenTitle } from "@/lib/token-page";
import { outcomeOf } from "@/lib/outcome";

interface Props {
  params: Promise<{ contract: string }>;
}

/** One page for each token of the atlas. Any other address is not a page. */
export const dynamicParams = false;
export const generateStaticParams = () => atlas.tokens.map(({ contract }) => ({ contract }));

const MINUTE_MS = 60_000;
const LINK = "inline-flex min-h-touch items-center underline";

const recordOf = async (params: Props["params"]) => {
  const { contract } = await params;
  return atlas.tokens.find((token) => token.contract === contract) ?? notFound();
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const record = await recordOf(params);
  const values = { symbol: displaySymbol(record.symbol), contract: shortAddress(record.contract) };
  return pageMetadata(tokenPath(record.contract), t("token.metaTitle", values), `${tokenTitle(record)} ${tokenLead(record)}`);
}

export default async function TokenPage({ params }: Props) {
  const record = await recordOf(params);
  const { contract, activity, wasm_hash, verdict } = record;
  const twins = sameBuild(atlas, record);
  const way = wayOf(contract);
  const outcomes = [verdict.w, verdict.m].map(outcomeOf);
  return (
    <main id="main" className="mx-auto max-w-page px-4 sm:px-8">
      <FontPreload />
      <a href="/#atlas" className={`${LINK} mt-2 text-note md:mt-6`}>{t("token.back")}</a>
      <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 md:gap-x-6">
        <span className={`pt-0.5 md:pt-1 ${TONE[verdict.w]}`}><Sign verdict={verdict.w} className="size-8 md:size-12" /></span>
        <h1 className="max-w-measure text-title wrap-anywhere">{tokenTitle(record)}</h1>
        <p className="mt-4 max-w-measure text-lead max-md:col-span-2 md:col-start-2">{tokenLead(record)}</p>
      </div>

      <div className="mt-8"><TokenMeasurement saved={record} probeId={atlas.probe.id} cacheMinutes={settings.web.cacheMs / MINUTE_MS} /></div>

      <section aria-labelledby="repeat" className="mt-12">
        <h2 id="repeat" className="text-heading">{t("evidence.repeat")}</h2>
        <p className="mt-3 mb-3 max-w-measure">{t("token.repeatLead")}</p>
        <CopyCommand command={record.reproduce} />
      </section>

      <section aria-labelledby="details" className="@container mt-12">
        <h2 id="details" className="mb-4 text-heading">{t("token.details")}</h2>
        <Facts record={record}>
          <SupplyFacts record={record} />
          {activity && (
            <Fact name={t("atlas.transfers")}>
              <span className="tabular">{t("token.transfers", { transfers: activity.transfers, ledgers: activity.window_ledgers })}</span>
            </Fact>
          )}
          {wasm_hash !== null && <Fact name={t("builds.hash")}><code className="break-all">{wasm_hash}</code></Fact>}
          {twins.length > 0 && (
            <Fact name={t("token.sameBuild")}>
              <ul className="flex flex-wrap gap-x-5 @max-2xl:mt-0 @2xl:-mt-2.5">
                {twins.map((twin) => (
                  <li key={twin.contract}>
                    <a href={tokenPath(twin.contract)} className={`${LINK} min-w-touch gap-2`}>
                      <b>{displaySymbol(twin.symbol)}</b> <code className="text-small">{shortAddress(twin.contract)}</code>
                    </a>
                  </li>
                ))}
              </ul>
            </Fact>
          )}
        </Facts>
      </section>

      <section aria-labelledby="badge" className="mt-12">
        <h2 id="badge" className="text-heading">{t("token.team")}</h2>
        <p className="mt-3 max-w-measure">{t("token.badgeLead")}</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- the badge as a README shows it */}
        <img src={`/badge/${contract}.svg`} alt={t("token.badgeAlt")} height={20} className="my-4 h-5" />
        <CopyCommand command={badgeMarkdown(record)} />
        {outcomes.some((outcome) => outcome === "refuses" || outcome === "drops") && (
          <p className="mt-4 flex flex-wrap gap-x-6 text-note">
            <a href="/fix" className={LINK}>{t("token.fix")}</a>
            {way === "deposit" && <a href="/#run" className={LINK}>{t("token.deposit")}</a>}
            {way === "router" && <a href="/#router" className={LINK}>{t("token.router")}</a>}
          </p>
        )}
      </section>
    </main>
  );
}
