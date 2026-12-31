import { newReceiver, runDepositDemo } from "@wira/core/deposit-demo";
import deployment from "../../../../../../deployments/testnet.json" with { type: "json" };
import { demoRoute, testnet } from "@/lib/demo-runs";

const contracts = { factory: deployment.deposit_factory.contract, token: deployment.sample_token.contract };

export const dynamic = "force-dynamic";

export const POST = demoRoute(
  (signal, id) => runDepositDemo({ ...testnet, contracts: { ...contracts, receiver: newReceiver() }, signal, ...(id !== undefined && { id }) }),
  true,
);
