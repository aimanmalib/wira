"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { isAmount, type CustomerPayment, type PaidCustomer } from "@wira/core/payment";
import { explorerUrl } from "@/lib/site";
import { t } from "@/lib/text";
import type { PayFailure, PayNetwork, PayStep } from "@/lib/wallet-payment";
import { Id } from "./id";
import { Sign } from "./sign";

type State =
  | { step: "ready"; note?: string }
  | { step: PayStep | "mint" }
  | { step: "failed"; failure: PayFailure }
  | { step: "paid"; paid: PaidCustomer };

interface Props {
  /** The recipient without the number, as it is shown everywhere on the page. */
  recipient: string;
  payment: CustomerPayment;
  name: string;
  /** Anyone can mint this token. */
  testToken: boolean;
  testAmount: string;
  network: PayNetwork;
  networkName: string;
  wallet: { name: string; url: string };
}

const MAIN = "h-12 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted max-sm:w-full";
const SECOND = "min-h-touch rounded-control border border-ink bg-panel px-4 text-note font-bold hover:bg-page disabled:text-muted max-sm:w-full";
const BUSY = ["connect", "check", "sign", "send", "mint"];
/** The page waits for a window of the wallet, which a person can close without an answer. */
const WAITING = ["connect", "sign", "mint"];

/** The wallet and the code that talks to the network are loaded by the first press, not with the page. */
export function WalletPay({ recipient, payment, name, testToken, testAmount, network, networkName, wallet }: Props) {
  const [found, setFound] = useState<boolean | null>(null);
  const [amount, setAmount] = useState(payment.amount);
  const [wrong, setWrong] = useState(false);
  const [state, setState] = useState<State>({ step: "ready" });
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController>(null);
  const field = useId();
  const busy = BUSY.includes(state.step);
  const fixed = payment.amount !== "";
  const words = { wallet: wallet.name, token: name, network: networkName };

  useEffect(() => {
    let here = true;
    void import("@/lib/varial").then(({ hasWallet }) => hasWallet()).catch(() => false).then((answer) => here && setFound(answer));
    return () => void (here = false);
  }, []);

  const begin = () => {
    running.current = new AbortController();
    setState({ step: "connect" });
    return running.current.signal;
  };
  const pay = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!isAmount(amount.trim())) {
      setWrong(true);
      input.current?.focus();
      return;
    }
    const signal = begin();
    const { payFromWallet } = await import("@/lib/wallet-payment");
    const result = await payFromWallet(network, { ...payment, amount: amount.trim() }, { signal, onStep: (step) => setState({ step }) });
    setState("done" in result ? { step: "paid", paid: result.done } : { step: "failed", failure: result.failure });
  };
  const top = async () => {
    const signal = begin();
    const { mintFromWallet } = await import("@/lib/wallet-payment");
    const result = await mintFromWallet(network, payment.token, testAmount, { signal, onStep: (step) => setState({ step: step === "sign" ? "mint" : step }) });
    setState("done" in result ? { step: "ready", note: t("pay.wallet.topped") } : { step: "failed", failure: result.failure });
  };
  const add = async () => {
    const signal = begin();
    const [{ addToWallet }, { payFailure }] = await Promise.all([import("@/lib/varial"), import("@/lib/wallet-payment")]);
    try {
      await addToWallet(payment.contract, network.passphrase, signal);
      setState({ step: "ready", note: t("pay.wallet.added") });
    } catch (error) {
      setState({ step: "failed", failure: payFailure(error, false) });
    }
  };

  if (found === null) return <p className="mt-3 text-note text-muted" data-wallet="looking">{t("pay.wallet.looking", words)}</p>;
  if (!found) {
    return (
      <p className="mt-3 text-note" data-wallet="missing">
        <b>{t("pay.wallet.missing", words)}</b> {t("pay.wallet.missingPlain")} {t("pay.wallet.missingOther")}{" "}
        <a href={wallet.url} className="underline">{t("pay.wallet.get", words)}</a>
      </p>
    );
  }
  if (state.step === "paid") {
    const { id, amount: received, tx } = state.paid;
    return (
      <div role="status" className="mt-3" data-wallet="paid">
        <p className="flex items-start gap-2.5 text-lead leading-snug font-bold text-yes">
          <Sign verdict="tags_id" />
          <span>{t("pay.wallet.paid")} <Id>{id}</Id></span>
        </p>
        <p className="mt-2 text-note">{t("pay.wallet.paidAmount", { ...words, amount: received })}</p>
        <a href={explorerUrl("testnet", "tx", tx)} className="inline-flex min-h-touch items-center text-note font-bold underline">{t("pay.wallet.seePaid")}</a>
      </div>
    );
  }
  const failure = state.step === "failed" ? state.failure : null;
  const short = failure?.code === "unfunded" || failure?.code === "balance";
  return (
    <form onSubmit={pay} noValidate className="mt-3" data-wallet={state.step}>
      {!fixed && (
        <label className="grid max-w-64 gap-1 text-note">
          {t("pay.wallet.amount", words)}
          <input
            ref={input}
            value={amount}
            onChange={({ target }) => (setAmount(target.value), setWrong(false))}
            inputMode="decimal"
            autoComplete="off"
            maxLength={40}
            disabled={busy}
            aria-invalid={wrong}
            aria-describedby={wrong ? `${field}-wrong` : undefined}
            className="h-12 w-full min-w-0 rounded-control border border-field bg-panel px-3 font-mono text-body text-ink caret-ink aria-invalid:border-no"
          />
        </label>
      )}
      {wrong && <p id={`${field}-wrong`} role="alert" className="mt-1 text-note font-bold text-no">{t("pay.wallet.wrongAmount")}</p>}
      {isAmount(amount.trim()) && (
        <p className="mt-3 text-note" data-testid="review">
          {t("pay.wallet.review", { ...words, amount: amount.trim() })} <code className="text-small break-all">{recipient}</code> {t("pay.wallet.forId")} <Id>{payment.id}</Id>
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={MAIN}>{t("pay.wallet.pay", words)}</button>
        {payment.through === "twin" && <button type="button" disabled={busy} onClick={add} className={SECOND}>{t("pay.wallet.add", words)}</button>}
      </div>
      <div aria-live="polite" className="mt-3 text-note">
        {busy && <p className="font-bold">{t(`pay.wallet.step.${state.step}`, words)}</p>}
        {state.step === "ready" && state.note && <p className="font-bold text-yes">{state.note}</p>}
        {failure && (
          <p className="flex items-start gap-2.5 font-bold text-no">
            <Sign verdict="unknown" />
            <span className="wrap-anywhere">{t(`pay.wallet.failure.${failure.code}`, { ...words, message: failure.message })}</span>
          </p>
        )}
      </div>
      {WAITING.includes(state.step) && (
        <button type="button" onClick={() => running.current?.abort()} className={`mt-3 ${SECOND}`}>{t("pay.wallet.stop")}</button>
      )}
      {short && testToken && (
        <button type="button" onClick={top} className={`mt-3 ${SECOND}`}>{t("pay.wallet.top", { ...words, amount: testAmount })}</button>
      )}
    </form>
  );
}
