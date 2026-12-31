import { routes } from "@/lib/answers";
import { t } from "@/lib/text";
import { Fold } from "./fold";

type State = "works" | "testnet" | "mock";

const PARTS: [part: string, state: State][] = [
  ["atlas", "works"],
  ["check", "works"],
  ["try", "works"],
  ["deposit", "testnet"],
  ["router", "testnet"],
  ["sample", "mock"],
  ["wallet", "testnet"],
];

const TONE: Record<State, string> = { works: "text-yes", testnet: "text-partial", mock: "text-partial" };

export function Wired({ date }: { date: string }) {
  return (
    <section id="limits" aria-labelledby="limits-title" className="mt-section scroll-mt-4">
      <Fold title={t("wired.title")} as="h2" size="text-heading" titleId="limits-title" wideTitle>
        <dl className="border-b border-rule md:mt-6">
          {PARTS.map(([part, state]) => (
            <div key={part} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 border-t border-rule py-3.5 md:grid-cols-[14rem_9rem_minmax(0,1fr)]">
              <dt className="font-bold">{t(`wired.${part}`)}</dt>
              <dd className={`font-bold ${TONE[state]}`}>{t(`wired.${state}`)}</dd>
              <dd className="text-muted max-md:col-span-2">{t(`wired.${part}Note`, { date, total: routes.totals.tokens })}</dd>
            </div>
          ))}
        </dl>
      </Fold>
    </section>
  );
}
