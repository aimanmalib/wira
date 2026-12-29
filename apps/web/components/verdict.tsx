import type { Basis, Verdict } from "@wira/core/classify";
import { t } from "@/lib/text";
import { Sign } from "./sign";

export const TONE: Record<Verdict, string> = {
  tags_id: "text-yes",
  drops_id: "text-partial",
  accepts_static: "text-partial",
  rejects: "text-no",
  rejects_static: "text-no",
  not_sep41: "text-muted",
  unknown: "text-muted",
};

export function VerdictLabel({ verdict, basis }: { verdict: Verdict; basis?: Basis }) {
  return (
    <span className={`inline-flex items-start gap-2 font-bold ${TONE[verdict]}`}>
      <Sign verdict={verdict} />
      <span className="pt-0.5">{t(`verdict.${basis === "sac" ? "sac" : verdict}`)}</span>
    </span>
  );
}
