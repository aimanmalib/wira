import { measureToken } from "@wira/core";
import settings from "../../../../../wira.config.json" with { type: "json" };
import { checkHandler } from "@/lib/check-handler";
import { CheckService } from "@/lib/check-service";
import { clientFinder } from "@/lib/client-ip";
import { config, pools } from "@/lib/rpc-pools";

const service = new CheckService(
  async (network, token) => (await measureToken(pools.get(network)!, config, token, { network })).record,
  settings.web,
);

export const dynamic = "force-dynamic";

export const GET = checkHandler({
  service,
  networks: [...pools.keys()],
  findClient: clientFinder(settings.web.trustedProxies),
});
