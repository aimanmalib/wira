const WIRA = "https://wira.sasateguh.com";

/** What to tell the payer before they sign, or null when the id will arrive with the payment. */
export async function warningBeforeSend(token: string, to: string): Promise<string | null> {
  const kind = to.startsWith("W") ? "w" : to.startsWith("M") ? "m" : null;
  if (kind === null) return null; // A plain address carries no id.

  const unchecked = "This token could not be checked. Send a small amount first.";
  const response = await fetch(`${WIRA}/api/check?${new URLSearchParams({ token })}`).catch(() => null);
  if (!response?.ok) return unchecked;
  const answer = (await response.json()) as { schema: number; verdict: { w: string; m: string } };
  if (answer.schema !== 1) return unchecked;

  switch (answer.verdict[kind]) {
    case "tags_id":
      return null;
    case "drops_id":
      return "The payment would arrive without its id. The receiver may not know it is yours.";
    case "rejects":
    case "rejects_static":
      return "This token cannot be paid to this kind of address.";
    default:
      return "It is not confirmed that the id arrives with this token. Send a small amount first.";
  }
}
