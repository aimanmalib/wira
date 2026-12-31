import settings from "../../../../../../wira.config.json" with { type: "json" };
import { atlas } from "@/lib/atlas";
import { ANY_ORIGIN } from "@/lib/cors";
import { LINES, writeJsonLines } from "@/lib/json-lines";
import { site } from "@/lib/site";
import { TryAllService } from "@/lib/try-all";
import { tryOnMainnet } from "@/lib/try-mainnet";

const { cacheMs, concurrentChecks } = settings.web;
const service = new TryAllService((token) => tryOnMainnet(site.customer, token), atlas.sample.custom, { keepMs: cacheMs, atOnce: concurrentChecks });

export const dynamic = "force-dynamic";

/** GET /api/try/all, one JSON object a line. */
export const GET = () => new Response(writeJsonLines(service.watch()), { headers: { ...ANY_ORIGIN, ...LINES } });
