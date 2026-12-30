import type { Verdict } from "@wira/core/classify";

/**
 * Signs of the verdicts. The ring is the address that is paid and the yellow dot is the id.
 * "plain" is an address without an id. A broken ring means the spec said so and no simulation confirmed it.
 */
export function Sign({ verdict, className = "size-6" }: { verdict: Verdict | "plain"; className?: string }) {
  const specOnly = verdict === "rejects_static" || verdict === "accepts_static" || verdict === "not_sep41";
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`${className} shrink-0 fill-none stroke-current stroke-2`}>
      <circle cx="12" cy="12" r="9.5" className="fill-panel" strokeDasharray={specOnly ? "3.6 2.37" : undefined} />
      <Inside verdict={verdict} />
    </svg>
  );
}

function Inside({ verdict }: { verdict: Verdict | "plain" }) {
  switch (verdict) {
    case "plain":
      return null;
    case "tags_id":
      return <circle cx="12" cy="12" r="4" className="fill-id stroke-id-edge" />;
    case "drops_id":
    case "accepts_static":
      return <circle cx="12" cy="12" r="4" />;
    case "rejects":
    case "rejects_static":
      return <path d="M7 12h10" className="stroke-3" />;
    case "not_sep41":
      return <path d="m8.5 8.5 7 7m0-7-7 7" />;
    case "unknown":
      return <path d="M12 6.5v6.5m0 2.5v2" />;
  }
}
