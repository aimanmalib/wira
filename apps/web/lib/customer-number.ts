const MOST = 2n ** 64n - 1n;

/** A customer number as a visitor types it: a whole number from 0 to 2^64 - 1. Null for anything else. */
export function customerNumber(typed: string): bigint | null {
  const digits = typed.trim();
  if (!/^\d{1,20}$/.test(digits)) return null;
  const number = BigInt(digits);
  return number > MOST ? null : number;
}
