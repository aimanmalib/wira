import { AddressError, parseAddress } from "@wira/core";
import settings from "../../../../../wira.config.json" with { type: "json" };
import { atlas } from "@/lib/atlas";
import { badgeOf } from "@/lib/badge";
import { ANY_ORIGIN } from "@/lib/cors";

/** GET /badge/C….svg */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> {
  const { file } = await params;
  const contract = file.replace(/\.svg$/, "");
  if (contract === file || !isContract(contract)) {
    return Response.json({ error: "invalid_address" }, { status: 400, headers: { ...ANY_ORIGIN, "Cache-Control": "no-store" } });
  }
  return new Response(badgeOf(atlas, contract), {
    headers: {
      ...ANY_ORIGIN,
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": `public, max-age=${settings.web.badgeCacheSeconds}`,
    },
  });
}

function isContract(address: string): boolean {
  try {
    return parseAddress(address).kind === "C";
  } catch (error) {
    if (error instanceof AddressError) return false;
    throw error;
  }
}
