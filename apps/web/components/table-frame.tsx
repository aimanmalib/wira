import type { ReactNode } from "react";
import { t } from "@/lib/text";

/** One token or one build. On a phone each is a card of its own. */
export const ITEM = "border-rule max-md:border max-md:border-ink max-md:bg-panel md:not-last:border-b";

interface FrameProps {
  first: string;
  label: string;
  /** The rows also give the way to pay an id. That column needs a wide screen: below it, the way is a line of its own. */
  way?: boolean;
  children: ReactNode;
}

/** The head and the border that the list of tokens and the list of builds share. */
export function TableFrame({ first, label, way = false, children }: FrameProps) {
  return (
    <div className="md:border md:border-ink md:bg-panel">
      <div aria-hidden="true" className={`grid atlas-columns gap-x-8 border-b border-ink px-5 py-3 text-small text-muted max-md:hidden ${way ? "lg:atlas-columns-way" : ""}`}>
        <span>{first}</span>
        <span className="text-right">{t("atlas.transfers")}</span>
        <span>{t("atlas.w")}</span>
        <span>{t("atlas.m")}</span>
        {way && <span className="max-lg:hidden">{t("way.column")}</span>}
        <span className="w-4" />
      </div>
      <ul aria-label={label} className="max-md:grid max-md:gap-3">{children}</ul>
    </div>
  );
}
