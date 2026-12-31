import { totalPaid } from "@wira/core";
import { atlas, exchanges, tally } from "@/lib/atlas";
import { recordedDeposit } from "@/lib/recorded-run";
import { site } from "@/lib/site";
import { t, type Values } from "@/lib/text";
import { Fold } from "./fold";

const STROOPS = 1e7;

/** What people ask first. Every figure comes from the saved measurements, so an answer cannot fall behind them. */
export function questions(): { name: string; values?: Values; href?: string }[] {
  const paid = totalPaid(exchanges.addresses);
  const count = exchanges.addresses.length;
  const signs = Object.fromEntries(tally(atlas).groups.map(({ outcome, signs }) => [outcome, signs.length]));
  const total = atlas.totals.custom_tokens;
  const counted = Object.values(signs).reduce((sum, some) => sum + some, 0);
  const [first, next] = recordedDeposit().steps.flatMap((step) => (step.step === "credited" ? [(Number(step.fee) / STROOPS).toFixed(4)] : []));
  return [
    { name: "today", values: { projects: site.leftOut.map(({ project }) => project).join(" and ") }, href: "#left-out" },
    { name: "sender", values: { payments: paid.received, count, shared: paid.shared_sender } },
    { name: "why", values: { ...signs, total, other: total - counted } },
    { name: "mainnet", href: "#try" },
    { name: "money" },
    { name: "cost", values: { first: first!, next: next! } },
  ];
}

export function QuestionsSection() {
  return (
    <section id="questions" aria-labelledby="questions-title" className="mt-section scroll-mt-4">
      <h2 id="questions-title" className="text-heading">{t("questions.title")}</h2>
      <ul className="mt-5 grid grid-cols-1 gap-x-14 md:mt-6 md:grid-cols-2 md:gap-y-7">
        {questions().map(({ name, values, href }) => (
          <li key={name} className="max-md:-mt-px">
            <Fold title={t(`questions.${name}`)} wideTitle size="max-md:text-body md:text-lead">
              <p className="max-w-measure md:mt-1.5">{t(`questions.${name}Answer`, values)}</p>
              {href && (
                <p className="text-note">
                  <a href={href} className="inline-flex min-h-touch items-center underline">{t(`questions.${name}Link`)}</a>
                </p>
              )}
            </Fold>
          </li>
        ))}
      </ul>
    </section>
  );
}
