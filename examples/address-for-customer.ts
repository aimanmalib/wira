const WIRA = "https://wira.sasateguh.com";

/** The address a deposit page shows to one customer, or null when this token has none yet. */
export async function addressForCustomer(token: string, treasury: string, customer: bigint): Promise<string | null> {
  const question = new URLSearchParams({ token, to: treasury, id: String(customer), network: "mainnet" });
  const response = await fetch(`${WIRA}/api/address?${question}`);
  if (!response.ok) throw new Error(`Wira answered with status ${response.status}`);
  const answer = (await response.json()) as { schema: number; route: string; address: string | null; network: string };
  if (answer.schema !== 1 || answer.network !== "mainnet") throw new Error("This answer is not one this page knows");

  switch (answer.route) {
    case "direct": // An M or W address. The transfer names the customer.
    case "deposit": // An address of this customer alone. Call sweep after a payment, then credit the id it names.
      return answer.address;
    default: // The payer would have to call the router, or nothing is known to work.
      return null;
  }
}
