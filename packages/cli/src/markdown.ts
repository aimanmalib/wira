import { printable } from "@wira/core";

/** A symbol is chosen by the contract. It must not be able to add markup to the page. */
export function cell(text: string): string {
  return printable(text).replace(/[\\`*_[\]<>|&~#!]/g, "\\$&");
}
