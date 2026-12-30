import type { DiffLine, Hunk } from "@wira/core/source-change";
import { t } from "@/lib/text";
import { Id } from "./id";

const ID_FIELD = "to_muxed_id";

const LINE = {
  same: { sign: " ", tag: "span", tone: "text-muted" },
  removed: { sign: "-", tag: "del", tone: "bg-no/10" },
  added: { sign: "+", tag: "ins", tone: "bg-yes/10" },
} as const;

/** One hunk of the change. The sign is text, so that the difference does not rest on colour. Long lines wrap on a phone. */
export function Diff({ hunk, label }: { hunk: Hunk; label: string }) {
  return (
    <pre role="region" aria-label={label} className="border border-ink bg-panel py-3 font-mono text-small whitespace-pre-wrap">
      <code>{hunk.lines.map((line, at) => <Line key={at} {...line} />)}</code>
    </pre>
  );
}

function Line({ kind, text }: DiffLine) {
  const { sign, tag: Tag, tone } = LINE[kind];
  return (
    <Tag className={`grid grid-cols-[2ch_minmax(0,1fr)] px-2 no-underline sm:px-4 ${tone}`}>
      <span className="select-none">
        <span aria-hidden="true">{sign}</span>
        {kind !== "same" && <span className="sr-only">{t(`fix.${kind}`)}</span>}
      </span>
      <span className="wrap-anywhere">{kind === "added" ? markId(text) : text}{"\n"}</span>
    </Tag>
  );
}

function markId(text: string) {
  return text.split(new RegExp(`\\b(${ID_FIELD})\\b`)).map((part, at) => (part === ID_FIELD ? <Id key={at}>{part}</Id> : part));
}
