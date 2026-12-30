import { runDepositDemo } from "@wira/core/deposit-demo";
import deployment from "../../../../../../deployments/testnet.json" with { type: "json" };
import { demoRoute, testnet } from "@/lib/demo-runs";

const contracts = {
  factory: deployment.deposit_factory.contract,
  token: deployment.sample_token.contract,
  receiver: deployment.receiver.contract,
};

export const dynamic = "force-dynamic";

export const POST = demoRoute((signal) => runDepositDemo({ ...testnet, contracts, signal }));
