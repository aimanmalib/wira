import { runRouterDemo } from "@wira/core/router-demo";
import deployment from "../../../../../../deployments/testnet.json" with { type: "json" };
import settings from "../../../../../../wira.config.json" with { type: "json" };
import { clientFinder } from "@/lib/client-ip";
import { routerDemoHandler } from "@/lib/router-demo-handler";
import { RouterDemoService } from "@/lib/router-demo-service";
import { config, pools } from "@/lib/rpc-pools";

const contracts = {
  router: deployment.router.contract,
  token: deployment.sample_token.contract,
  receiver: deployment.receiver.contract,
};

const service = new RouterDemoService(
  (signal) =>
    runRouterDemo({ pool: pools.get("testnet")!, passphrase: config.networks["testnet"]!.passphrase, contracts, signal }),
  config.routerDemo,
);

export const dynamic = "force-dynamic";

export const POST = routerDemoHandler({
  service,
  enabled: config.routerDemo.enabled,
  findClient: clientFinder(settings.web.trustedProxies),
});
