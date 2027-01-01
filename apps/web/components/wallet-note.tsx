import type { Verdict } from "@wira/core/classify";
import recorded from "../../../fixtures/wallet/varial-5.55.0.json" with { type: "json" };
import paid from "../../../docs/images/wallet-paid.png";
import refused from "../../../docs/images/wallet-refused.png";
import { explorerUrl, site, repositoryFile } from "@/lib/site";
import { t } from "@/lib/text";
import { wallet, walletComparison, walletRows } from "@/lib/wallet";
import { Fold } from "./fold";
import { Sign } from "./sign";
import { TONE } from "./verdict";

/** The part of each picture of the send screen that a reader needs. */
const SCREENS = [
  { name: "refused", picture: refused, part: "object-[50%_30%]", tx: null },
  { name: "paid", picture: paid, part: "object-[50%_12%]", tx: recorded.deposit.sweep_tx },
] as const;

/** What one wallet did with a payment on testnet, and what it decides from the name of a parameter for each token. */
export function WalletNote() {
  const compared = walletComparison();
  const { tokens, offered, offeredAndDropped, notOfferedButNamed, acceptsW, namesW } = compared;
  const { name, formerly, version, released, parameter, sources } = wallet;
  return (
    <section id="wallets" aria-labelledby="wallets-title" className="mt-section scroll-mt-4" data-testid="wallet">
      <Fold title={t("wallet.title")} as="h2" size="text-heading" titleId="wallets-title" folds="wide">
        <p className="mt-3 max-w-measure">{t("wallet.lead", { name, formerly, version, released })}</p>
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-14">
          {SCREENS.map(({ name: screen, picture, part, tx }) => (
            <figure key={screen}>
              <img
                src={picture.src}
                width={picture.width}
                height={picture.height}
                loading="lazy"
                alt={t(`wallet.screen.${screen}Alt`)}
                className={`aspect-[10/6] h-auto w-full md:aspect-[10/7] border-2 border-ink object-cover ${part}`}
              />
              <figcaption className="mt-2 text-note">
                {t(`wallet.screen.${screen}`, { id: recorded.deposit.id })}
                {tx && <> <a href={explorerUrl("testnet", "tx", tx)} className="underline">{t("run.transaction")}</a></>}
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-5 max-w-measure font-bold max-md:hidden">{t("wallet.point")}</p>
        <Fold title={t("wallet.rules")} className="mt-5 md:mt-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-14">
            <div>
              <h3 className="font-bold">{t("wallet.nameTitle")}</h3>
              <p className="mt-2">{t("wallet.name", { parameter, offered, tokens, dropped: offeredAndDropped, named: notOfferedButNamed })}</p>
              <ul className="mt-4 border-b border-rule">
                {walletRows(compared).map(({ rule, signs }) => (
                  <li key={rule} data-rule={rule} className="border-t border-rule py-3">
                    <p className="text-note">
                      <b className="tabular">{signs.length}</b> {t(`wallet.${rule}`)}
                    </p>
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      {signs.map((verdict, i) => (
                        <span key={i} className={TONE[verdict]}><Sign verdict={verdict} className="size-5" /></span>
                      ))}
                    </p>
                    <p className="mt-1.5 text-note text-muted">{results(signs)}</p>
                  </li>
                ))}
              </ul>
              <p className="text-note">
                <a href={repositoryFile("docs/wallets.md")} className="inline-flex min-h-touch items-center underline">{t("wallet.table")}</a>
              </p>
            </div>
            <div>
              <h3 className="font-bold">{t("wallet.contractTitle")}</h3>
              <p className="mt-2">{t("wallet.contract", { accept: acceptsW, names: namesW, tokens })}</p>
              <p className="mt-4 text-note">
                {t("wallet.sources")} <a href={sources.contractRule} className="underline">{t("wallet.contractRule")}</a>,{" "}
                <a href={sources.nameRule} className="underline">{t("wallet.nameRule")}</a>,{" "}
                <a href={sources.change} className="underline">{t("wallet.change")}</a>.
              </p>
            </div>
          </div>
        </Fold>
      </Fold>
    </section>
  );
}

/** "2 accepts and tags the id, 10 …": the signs in words, for everyone who does not know them yet. */
function results(signs: Verdict[]): string {
  return [...new Set(signs)]
    .map((verdict) => `${t(`verdict.${verdict}`)}: ${signs.filter((sign) => sign === verdict).length}`)
    .join(". ") + ".";
}

/** Two projects that leave custom tokens out, in their own words. */
export function LeftOut() {
  return (
    <div id="left-out" className="scroll-mt-4">
      <h3 className="text-lead">{t("who.leftOut")}</h3>
      <ul className="mt-3 grid gap-5">
        {site.leftOut.map(({ project, text, url }) => (
          <li key={url}>
            <figure>
              <blockquote cite={url}>“{text.replaceAll("`", "")}”</blockquote>
              <figcaption className="mt-1 text-note">
                <a href={url} className="underline">{t("who.quoteBy", { project })}</a>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-note text-muted">{t("who.leftOutNote")}</p>
    </div>
  );
}
