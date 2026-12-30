import type { DepositStep } from "@wira/core/deposit-demo";
import type { DemoStep } from "@wira/core/router-demo";
import deployment from "../../../deployments/testnet.json" with { type: "json" };

/** A run saved in `deployments/`, as the steps a live run would send. */
export interface RecordedRun<Step> {
  date: string;
  steps: Step[];
}

const day = (recordedAt: string) => recordedAt.slice(0, 10);

function refusal() {
  const { plain, muxed, ledger } = deployment.demo.rejected_simulation;
  return { step: "refused" as const, error: muxed.error, ledger, plain, muxed };
}

export function recordedRun(): RecordedRun<DemoStep> {
  const { demo } = deployment;
  const { payer, to, id, routed_amount: amount, router_pay_tx: tx } = demo;
  return {
    date: day(demo.recorded_at),
    steps: [
      { step: "funded", payer, to, id, amount, tx: demo.mint_tx, ledger: demo.rejected_simulation.ledger },
      refusal(),
      { step: "routed", tx },
      { step: "event", id, amount, tx },
    ],
  };
}

/** `refusedOn`: the refusal of the same token and recipient was saved with the router run, on another day. */
export function recordedDeposit(): RecordedRun<DepositStep> & { refusedOn: string } {
  const { payer, sweeper, to, id, deposit, mint_tx, payments, recorded_at } = deployment.deposit_demo;
  const total = payments.reduce((sum, { amount }) => sum + BigInt(amount), 0n);
  return {
    date: day(recorded_at),
    refusedOn: day(deployment.demo.recorded_at),
    steps: [
      { step: "funded", payer, sweeper, to, id, amount: String(total), tx: mint_tx, ledger: payments[0]!.pay_ledger },
      refusal(),
      { step: "address", deposit },
      ...payments.flatMap(({ amount, pay_tx, pay_ledger, sweep_tx, sweep_ledger, sweep_fee }, i): DepositStep[] => [
        { step: "paid", round: i + 1, amount, tx: pay_tx, ledger: pay_ledger },
        { step: "credited", round: i + 1, id, amount, tx: sweep_tx, ledger: sweep_ledger, fee: sweep_fee },
      ]),
    ],
  };
}
