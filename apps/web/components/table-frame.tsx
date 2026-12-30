import type { ReactNode } from "react";
import { t } from "@/lib/text";

/** One token or one build. On a phone each is a card of its own. */
export const ITEM = "border-rule max-md:border max-md:border-ink max-md:bg-panel md:not-last:border-b";

/** The head and the border that the list of tokens and the list of builds share. */
export function TableFrame({ first, label, children }: { first: string; label: string; children: ReactNode }) {
  return (
    <div className="md:border md:border-ink md:bg-panel">
      <div aria-hidden="true" className="grid atlas-columns gap-x-8 border-b border-ink px-5 py-3 text-small text-muted max-md:hidden">
        <span>{first}</span>
        <span className="text-right">{t("atlas.transfers")}</span>
        <span>{t("atlas.w")}</span>
        <span>{t("atlas.m")}</span>
        <span className="w-4" />
      </div>
      <ul aria-label={label} className="max-md:grid max-md:gap-3">{children}</ul>
    </div>
  );
}
