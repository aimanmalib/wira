import type { DemoStep } from "@wira/core/router-demo";
import deployment from "../../../deployments/testnet.json" with { type: "json" };

/** The run saved in `deployments/`, as the steps a live run would send. */
export function recordedRun(): { date: string; steps: DemoStep[] } {
  const { demo } = deployment;
  const { plain, muxed, ledger } = demo.rejected_simulation;
  const { payer, to, id, routed_amount: amount, router_pay_tx: tx } = demo;
  return {
    date: demo.recorded_at.slice(0, 10),
    steps: [
      { step: "funded", payer, to, id, amount, tx: demo.mint_tx, ledger },
      { step: "refused", error: muxed.error, ledger, plain, muxed },
      { step: "routed", tx },
      { step: "event", id, amount, tx },
    ],
  };
}
