import type { Build, BuildSummary } from "@wira/core";
import type { Verdict } from "@wira/core/classify";
import { printable } from "@wira/core/printable";
import { shortAddress } from "@/lib/address";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import { displaySymbol, tokenPath } from "@/lib/token-name";
import { Chevron, Column, ROW } from "./atlas-table";
import { ITEM, TableFrame } from "./table-frame";
import { VerdictLabel } from "./verdict";

/** Shares have one decimal, so a smaller one would read as nothing. */
const SMALLEST_SHARE = 0.1;

export function BuildTable({ summary: { builds, drops } }: { summary: BuildSummary }) {
  return (
    <>
      <p className="mb-4 max-w-measure text-note">
        {drops.same_build > 1 ? t("builds.lead", { tokens: drops.tokens, same: drops.same_build }) : t("builds.leadShort")}{" "}
        {t("builds.projectNote")}
      </p>
      <TableFrame first={t("builds.tokens")} label={t("builds.title")}>
        {builds.map((build) => <Row key={build.wasm_hash ?? build.tokens[0]!.contract} build={build} />)}
      </TableFrame>
    </>
  );
}

function Row({ build }: { build: Build }) {
  const { wasm_hash, tokens, transfers, share_of_transfers: share, verdicts, conflict } = build;
  return (
    <li className={ITEM} data-build={wasm_hash}>
      <details className="group">
        <summary className={ROW}>
          <span className="min-w-0 max-md:col-span-2 max-md:pr-8">
            <span className="block text-body font-bold wrap-anywhere">{tokens.map(({ symbol }) => displaySymbol(symbol)).join(", ")}</span>
            <span className="block text-small text-muted">{t("builds.count", { count: tokens.length })}, {projects(build)}</span>
          </span>
          <span className="tabular max-md:col-span-2 md:text-right">
            <Column name={t("atlas.transfers")} />
            {transfers.toLocaleString("en-US")}
            <span className="block text-small text-muted">
              {share < SMALLEST_SHARE ? t("builds.shareSmall", { share: SMALLEST_SHARE }) : t("builds.share", { share })}
            </span>
          </span>
          <Verdicts name={t("atlas.w")} found={verdicts.map(({ w }) => w)} />
          <Verdicts name={t("atlas.m")} found={verdicts.map(({ m }) => m)} />
          <Chevron />
        </summary>
        <div className="grid gap-5 border-t border-rule px-4 py-5 text-note md:px-5 md:py-6">
          {conflict && <p className="font-bold">{t("builds.conflict")}</p>}
          <ul className="grid gap-x-10 md:grid-cols-2">
            {tokens.map(({ contract, symbol, transfers: moved }) => (
              <li key={contract} data-token={contract} className="flex flex-wrap items-center gap-x-3">
                <a href={tokenPath(contract)} className="inline-flex min-h-touch min-w-touch items-center font-bold wrap-anywhere underline">{displaySymbol(symbol)}</a>
                <a href={explorerUrl("public", "contract", contract)} className="inline-flex min-h-touch items-center underline"><code>{shortAddress(contract)}</code></a>
                <span className="tabular text-muted">{t("builds.transfers", { transfers: moved })}</span>
              </li>
            ))}
          </ul>
          {wasm_hash !== null && (
            <p>
              <span className="text-muted">{t("builds.hash")}</span> <code className="break-all">{wasm_hash}</code>
            </p>
          )}
        </div>
      </details>
    </li>
  );
}

/** One sign, or one for each different result among tokens that run the same code. */
function Verdicts({ name, found }: { name: string; found: Verdict[] }) {
  return (
    <span>
      <Column name={name} stacked />
      {[...new Set(found)].map((verdict) => <span key={verdict} className="block"><VerdictLabel verdict={verdict} /></span>)}
    </span>
  );
}

/** "Spiko, 1 unlabelled". A project is named only when a label names it. */
function projects({ projects: named, unlabelled }: Build): string {
  if (named.length === 0) return t("builds.unlabelled");
  return [...named.map(printable), ...(unlabelled === 0 ? [] : [t("builds.someUnlabelled", { count: unlabelled })])].join(", ");
}
