import { printable } from "@wira/core/printable";
import { t } from "./text";

/** The contract of XLM calls itself "native". */
export function displaySymbol(symbol: string | null): string {
  return symbol === "native" ? "XLM" : printable(symbol ?? t("check.unnamed"));
}

export function tokenPath(contract: string): string {
  return `/token/${contract}`;
}
