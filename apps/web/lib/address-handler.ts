import { ADDRESS_SCHEMA, AddressQuestionError, answerAddress, type AddressSources } from "@wira/core";
import { ANY_ORIGIN } from "./cors";

const HEADERS = { ...ANY_ORIGIN, "Cache-Control": "no-store" };

/** GET /api/address?token=C…&to=G…&id=7&network=mainnet. Like the atlas it only reads files, so it has no limit of its own. */
export function addressHandler(sources: AddressSources) {
  return (request: Request): Response => {
    const query = new URL(request.url).searchParams;
    const value = (name: string) => query.get(name)?.trim() ?? "";
    const network = query.get("network") ?? "mainnet";
    try {
      const answer = answerAddress(sources, { token: value("token"), to: value("to"), id: value("id"), network });
      return Response.json(answer, { headers: HEADERS });
    } catch (error) {
      if (!(error instanceof AddressQuestionError)) throw error;
      return Response.json({ schema: ADDRESS_SCHEMA, error: error.code }, { status: 400, headers: HEADERS });
    }
  };
}
