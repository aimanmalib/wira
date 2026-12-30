import { routes } from "@/lib/answers";
import { t } from "@/lib/text";

type State = "works" | "testnet" | "mock" | "missing";

const PARTS: [part: string, state: State][] = [
  ["atlas", "works"],
  ["check", "works"],
  ["deposit", "testnet"],
  ["router", "testnet"],
  ["sample", "mock"],
  ["wallet", "missing"],
];

const TONE: Record<State, string> = { works: "text-yes", testnet: "text-partial", mock: "text-partial", missing: "text-no" };

export function Wired({ date }: { date: string }) {
  return (
    <section id="limits" aria-labelledby="limits-title" className="mt-section scroll-mt-4">
      <h2 id="limits-title" className="text-heading">{t("wired.title")}</h2>
      <dl className="mt-6 border-b border-rule">
        {PARTS.map(([part, state]) => (
          <div key={part} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 border-t border-rule py-3.5 md:grid-cols-[14rem_9rem_minmax(0,1fr)]">
            <dt className="font-bold">{t(`wired.${part}`)}</dt>
            <dd className={`font-bold ${TONE[state]}`}>{t(`wired.${state}`)}</dd>
            <dd className="text-muted max-md:col-span-2">{t(`wired.${part}Note`, { date, total: routes.totals.tokens })}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
