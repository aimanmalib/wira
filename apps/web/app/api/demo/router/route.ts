import { runRouterDemo } from "@wira/core/router-demo";
import deployment from "../../../../../../deployments/testnet.json" with { type: "json" };
import { demoRoute, testnet } from "@/lib/demo-runs";

const contracts = {
  router: deployment.router.contract,
  token: deployment.sample_token.contract,
  receiver: deployment.receiver.contract,
};

export const dynamic = "force-dynamic";

export const POST = demoRoute((signal) => runRouterDemo({ ...testnet, contracts, signal }));
