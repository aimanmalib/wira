import type { Atlas, TokenRecord, Verdict } from "@wira/core";
import tokens from "../design/tokens.json" with { type: "json" };
import { t } from "./text";

const { ink, panel, id, yes, partial, no, muted } = tokens.color;

const COLORS: Record<Verdict, string> = {
  tags_id: yes,
  drops_id: partial,
  rejects: no,
  rejects_static: no,
  accepts_static: partial,
  not_sep41: muted,
  unknown: muted,
};
/** With two results on one badge, its colour is that of the one further down this list. */
const CONCERN: Verdict[] = ["tags_id", "accepts_static", "drops_id", "unknown", "not_sep41", "rejects_static", "rejects"];

/** The badge of one contract, from the last scan. A contract the scan did not measure gets a badge that says so. */
export function badgeOf({ tokens: measured }: Pick<Atlas, "tokens">, contract: string): string {
  const record = measured.find((token) => token.contract === contract);
  if (!record) return drawBadge(t("badge.label"), t("badge.notMeasured"), muted);
  return drawBadge(t("badge.label"), badgeLabel(record), color(record), t("badge.ledger", { ledger: String(record.ledger) }));
}

export function badgeLabel({ verdict: { w, m } }: TokenRecord): string {
  if (w === m) return t(`badge.${w}`);
  return t("badge.apart", { w: t(`badge.${w}`), m: t(`badge.${m}`) });
}

function color({ verdict: { w, m } }: TokenRecord): string {
  return COLORS[CONCERN.indexOf(w) > CONCERN.indexOf(m) ? w : m];
}

const HEIGHT = 20;
const PADDING = 6;
const FONT_SIZE = 11;
/** The logo, with the space after it. */
const LOGO = 16;

/** A flat badge. An image in a README cannot load a font, so the text names common ones and is set to a fixed width. */
export function drawBadge(label: string, value: string, background: string, detail?: string): string {
  const [labelWidth, valueWidth] = [textWidth(label), textWidth(value)];
  const labelStart = PADDING + LOGO;
  const split = labelStart + labelWidth + PADDING;
  const width = split + PADDING + valueWidth + PADDING;
  const name = escapeXml(`${label}: ${value}`);
  const text = (x: number, length: number, content: string) =>
    `<text x="${x}" y="14" textLength="${length}" lengthAdjust="spacingAndGlyphs">${escapeXml(content)}</text>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" role="img" aria-label="${name}">`,
    `<title>${name}${detail === undefined ? "" : `, ${escapeXml(detail)}`}</title>`,
    `<clipPath id="r"><rect width="${width}" height="${HEIGHT}" rx="3"/></clipPath>`,
    `<g clip-path="url(#r)"><path fill="${ink}" d="M0 0h${split}v${HEIGHT}H0z"/><path fill="${background}" d="M${split} 0h${width - split}v${HEIGHT}H${split}z"/></g>`,
    `<circle cx="12" cy="10" r="5" fill="none" stroke="${panel}" stroke-width="1.5"/><circle cx="12" cy="10" r="2.2" fill="${id}"/>`,
    `<g fill="${panel}" font-family="Verdana,DejaVu Sans,Geneva,sans-serif" font-size="${FONT_SIZE}">`,
    text(labelStart, labelWidth, label),
    text(split + PADDING, valueWidth, value),
    "</g></svg>",
  ].join("");
}

/** Widths of Verdana, in thousandths of the font size. Other characters count as a wide one. */
const WIDTHS: Record<string, number> = {
  a: 601, b: 623, c: 521, d: 623, e: 596, f: 352, g: 623, h: 633, i: 274, j: 344, k: 592, l: 274, m: 973,
  n: 633, o: 607, p: 623, q: 623, r: 427, s: 521, t: 394, u: 633, v: 592, w: 818, x: 592, y: 592, z: 525,
  " ": 352, ",": 364, "(": 454, ")": 454, M: 843, W: 989,
};
const WIDE = 989;

function textWidth(text: string): number {
  const thousandths = [...text].reduce((sum, character) => sum + (WIDTHS[character] ?? WIDE), 0);
  return Math.ceil((thousandths * FONT_SIZE) / 1000);
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character]!);
}
