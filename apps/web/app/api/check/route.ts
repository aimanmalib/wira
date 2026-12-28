import { RpcPool, measureToken, readConfig } from "@wira/core";
import settings from "../../../../../wira.config.json" with { type: "json" };
import { checkHandler } from "@/lib/check-handler";
import { CheckService } from "@/lib/check-service";
import { clientFinder } from "@/lib/client-ip";

const config = readConfig(settings);

/** One pool for each network: its limit on parallel requests then covers all visitors together. */
const pools = new Map(
  Object.entries(config.networks).map(([name, { rpc }]) => [
    name,
    new RpcPool(rpc, config.rpc, {
      onFailure: ({ host, method, message }) => console.error(`rpc: ${host} ${method}: ${message}`),
    }),
  ]),
);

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
