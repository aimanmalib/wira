import type { ReactNode } from "react";
import { t } from "@/lib/text";

const OPTION =
  "flex min-h-touch cursor-pointer items-center justify-center px-5 text-note font-bold hover:bg-page " +
  "has-checked:bg-ink has-checked:text-panel has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";

/** Two lists of the same tokens. The choice is a pair of radio buttons and CSS, so it works without JavaScript. */
export function AtlasViews({ byToken, byBuild }: { byToken: ReactNode; byBuild: ReactNode }) {
  return (
    <div className="group/views mt-6">
      <fieldset className="mb-4">
        <legend className="sr-only">{t("builds.view")}</legend>
        <div className="grid grid-cols-2 border border-ink bg-panel sm:inline-grid">
          <label className={OPTION}>
            <input type="radio" name="atlas-view" value="token" defaultChecked className="sr-only" />
            {t("builds.byToken")}
          </label>
          <label className={`${OPTION} border-l border-ink`}>
            <input type="radio" name="atlas-view" value="build" className="sr-only" />
            {t("builds.byBuild")}
          </label>
        </div>
      </fieldset>
      <div data-view="token" className="group-has-[input[value=build]:checked]/views:hidden">{byToken}</div>
      <div data-view="build" className="hidden group-has-[input[value=build]:checked]/views:block">{byBuild}</div>
    </div>
  );
}
