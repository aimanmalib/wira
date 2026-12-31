import type { PayLink } from "./pay";

/** The payment link for one customer, from the root of the site. */
export function payPath({ token, to, id, amount, network }: Pick<PayLink, "token" | "to" | "id"> & Partial<PayLink>): string {
  return `/pay?${new URLSearchParams({ token, to, id, ...(amount && { amount }), ...(network && { network }) })}`;
}
