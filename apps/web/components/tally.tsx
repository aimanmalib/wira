import type { Verdict } from "@wira/core/classify";
import type { Outcome } from "@/lib/outcome";
import { t } from "@/lib/text";
import { Sign } from "./sign";
import { TONE } from "./verdict";

/** The census drawn with the signs of the atlas: one sign is one token, so the rows compare by length. */
export function Tally({ groups }: { groups: { outcome: Outcome; signs: Verdict[] }[] }) {
  return (
    <ul className="mt-3 md:mt-8" data-testid="tally">
      {groups.map(({ outcome, signs }) => (
        <li key={outcome} className="flex items-center gap-x-3 border-t border-rule py-1.5 md:gap-x-5 md:py-4" data-outcome={outcome}>
          <b className="tabular w-[2ch] shrink-0 text-right text-figure">{signs.length}</b>
          <div className="min-w-0">
            <p className="text-note font-bold md:text-lead">{t(`headline.${outcome}`)}</p>
            <p className="mt-0.5 flex flex-wrap gap-0.75 md:mt-1.5 md:gap-1 xl:gap-1.5">
              {signs.map((verdict, i) => (
                <span key={i} className={TONE[verdict]}><Sign verdict={verdict} className="size-3.75 md:size-5" /></span>
              ))}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
