import { atlas } from "@/lib/atlas";
import { ANY_ORIGIN } from "@/lib/cors";

export const dynamic = "force-dynamic";

/** For a monitor: the site answers, and this is the scan it shows. It does not ask the public RPC endpoints. */
export function GET(): Response {
  return Response.json({ status: "ok", ledger: atlas.ledger }, { headers: { ...ANY_ORIGIN, "Cache-Control": "no-store" } });
}
