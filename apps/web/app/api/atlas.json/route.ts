import { atlas } from "@/lib/atlas";
import { ANY_ORIGIN } from "@/lib/cors";

export const dynamic = "force-static";

export function GET(): Response {
  return Response.json(atlas, { headers: ANY_ORIGIN });
}
