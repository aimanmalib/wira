import type { DiffLine, Hunk } from "@wira/core/source-change";
import { t } from "@/lib/text";
import { Id } from "./id";

const ID_FIELD = "to_muxed_id";

const LINE = {
  same: { sign: " ", tag: "span", tone: "text-muted" },
  removed: { sign: "-", tag: "del", tone: "bg-no/10" },
  added: { sign: "+", tag: "ins", tone: "bg-yes/10" },
} as const;

/** One hunk of the change. The sign is text, so that the difference does not rest on colour. */
export function Diff({ hunk, label }: { hunk: Hunk; label: string }) {
  return (
    <pre tabIndex={0} role="region" aria-label={label} className="overflow-x-auto border border-ink bg-panel py-3 font-mono text-small">
      <code className="block w-max min-w-full">
        {hunk.lines.map((line, at) => <Line key={at} {...line} />)}
      </code>
    </pre>
  );
}

function Line({ kind, text }: DiffLine) {
  const { sign, tag: Tag, tone } = LINE[kind];
  return (
    <Tag className={`block px-4 no-underline ${tone}`}>
      {kind !== "same" && <span className="sr-only">{t(`fix.${kind}`)} </span>}
      <span aria-hidden="true" className="select-none">{sign} </span>
      {kind === "added" ? markId(text) : text}
      {"\n"}
    </Tag>
  );
}

function markId(text: string) {
  return text.split(new RegExp(`\\b(${ID_FIELD})\\b`)).map((part, at) => (part === ID_FIELD ? <Id key={at}>{part}</Id> : part));
}
