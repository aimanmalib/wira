/** Names and errors come from contracts. Control and direction characters could rewrite a terminal or a page. */
export function printable(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "\uFFFD");
}
