import { atlas } from "@/lib/atlas";

export const dynamic = "force-static";

export function GET(): Response {
  return Response.json(atlas);
}
