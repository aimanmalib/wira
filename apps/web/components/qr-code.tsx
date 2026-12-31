import { qrPath } from "@/lib/qr";
import { t } from "@/lib/text";

/** A reader needs an empty margin of four modules around the code. */
const MARGIN = 4;

/** Dark on white in both themes, because many readers do not take the reverse. */
export function QrCode({ text }: { text: string }) {
  const { path, size } = qrPath(text);
  const side = size + 2 * MARGIN;
  return (
    <svg viewBox={`${-MARGIN} ${-MARGIN} ${side} ${side}`} role="img" aria-label={t("pay.qr")} shapeRendering="crispEdges" className="w-44 shrink-0 border border-rule bg-paper fill-on-id">
      <path d={path} />
    </svg>
  );
}
