"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { t } from "@/lib/text";

const OPTION =
  "flex min-h-touch cursor-pointer items-center justify-center px-5 text-note font-bold hover:bg-page " +
  "has-checked:bg-ink has-checked:text-panel has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";

/** Links of the menu, by the view that they open. */
const VIEW_OF: Record<string, string> = { "#atlas": "token", "#by-build": "build" };

/**
 * Two lists of the same tokens. The choice is a pair of radio buttons and CSS, so it works without JavaScript.
 * The script only lets a link choose the view.
 */
export function AtlasViews({ byToken, byBuild }: { byToken: ReactNode; byBuild: ReactNode }) {
  const choice = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    const open = (hash: string) => {
      const option = choice.current?.querySelector<HTMLInputElement>(`input[value="${VIEW_OF[hash]}"]`);
      if (option) option.checked = true;
    };
    const follow = () => open(window.location.hash);
    // A link to the address that is already open changes no hash, so clicks are read as well.
    const click = ({ target }: MouseEvent) => {
      const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href*='#']") : null;
      if (link) open(link.hash);
    };
    follow();
    window.addEventListener("hashchange", follow);
    document.addEventListener("click", click);
    return () => {
      window.removeEventListener("hashchange", follow);
      document.removeEventListener("click", click);
    };
  }, []);

  return (
    <div id="by-build" className="group/views mt-6 scroll-mt-4">
      <fieldset ref={choice} className="mb-4">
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
