/** "CBIJ…6VN" keeps both ends, which is how people compare addresses. */
export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

const BITS_PER_CHARACTER = 5;
/** Version byte and 32 key bytes come before the id in the SEP-23 layout. */
const BITS_BEFORE_ID = (1 + 32) * 8;
const ID_BITS = 64;

/** Splits an M or W address into the characters before, around and after its id. */
export function splitMuxed(address: string): { before: string; id: string; after: string } {
  const start = Math.floor(BITS_BEFORE_ID / BITS_PER_CHARACTER);
  const end = Math.ceil((BITS_BEFORE_ID + ID_BITS) / BITS_PER_CHARACTER);
  return { before: address.slice(0, start), id: address.slice(start, end), after: address.slice(end) };
}
