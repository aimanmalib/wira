"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/lib/text";
import { isDark, switchTheme, watchTheme } from "@/lib/theme";

/** Switches between light and dark. It is off until its script runs, as the server does not know the visitor's colours. */
export function ThemeButton() {
  const dark = useSyncExternalStore<boolean | null>(watchTheme, isDark, () => null);
  return (
    <button
      type="button"
      onClick={switchTheme}
      disabled={dark === null}
      aria-pressed={dark ?? false}
      aria-label={t("nav.dark")}
      title={t("nav.dark")}
      className="-mr-3 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center hover:text-muted"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 fill-none stroke-current stroke-2">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a9 9 0 0 1 0 18z" className="fill-current" />
      </svg>
    </button>
  );
}
