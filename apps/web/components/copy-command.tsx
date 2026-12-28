"use client";

import { useState } from "react";
import { t } from "@/lib/text";

type State = "copy" | "copied" | "copyFailed";

export function CopyCommand({ command }: { command: string }) {
  const [state, setState] = useState<State>("copy");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setState("copied");
    } catch {
      setState("copyFailed");
    }
  };
  return (
    <div className="flex flex-wrap items-start gap-2">
      <code className="min-w-0 flex-[1_1_16rem] border border-rule bg-page px-3 py-2.5 text-small break-all select-all">{command}</code>
      <button
        type="button"
        onClick={copy}
        className="min-h-touch shrink-0 rounded-control border border-ink bg-panel px-4 text-note font-bold hover:bg-page"
      >
        <span aria-live="polite">{t(`evidence.${state}`)}</span>
      </button>
    </div>
  );
}
