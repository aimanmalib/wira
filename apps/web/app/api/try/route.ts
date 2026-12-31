import settings from "../../../../../wira.config.json" with { type: "json" };
import { CheckService } from "@/lib/check-service";
import { clientFinder } from "@/lib/client-ip";
import { site } from "@/lib/site";
import { tryHandler } from "@/lib/try-handler";
import { tryOnMainnet } from "@/lib/try-mainnet";

const service = new CheckService(tryOnMainnet, settings.web);

export const dynamic = "force-dynamic";

export const GET = tryHandler({ service, usualId: site.customer, findClient: clientFinder(settings.web.trustedProxies) });
