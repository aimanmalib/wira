"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import type { AddressAnswer } from "@wira/core";
import type { Verdict } from "@wira/core/classify";
import { shortAddress } from "@/lib/address";
import type { ExampleAnswer } from "@/lib/answers";
import { askAddress, type AskFailure } from "@/lib/ask-address";
import { t } from "@/lib/text";
import { CopyCommand } from "./copy-command";
import { Fold } from "./fold";
import { Id, MuxedAddress } from "./id";
import { Sign } from "./sign";
import { TONE } from "./verdict";

interface Customer {
  to: string;
  id: string;
}

type State =
  | { step: "example"; answer: AddressAnswer }
  | { step: "asking" }
  | { step: "own"; answer: AddressAnswer; customer: Customer }
  | { step: "failed"; failure: AskFailure };

interface Props {
  tokens: ExampleAnswer[];
  /** Contracts with a button of their own. The first is chosen at the start. */
  picks: string[];
  example: Customer;
}

const FIELD = "h-12 w-full min-w-0 rounded-control border border-field bg-panel px-3 text-body text-ink";

/** Pick a token, and the way to pay one customer in it is there at once. */
export function AddressPanel({ tokens, picks, example }: Props) {
  const find = (contract: string) => tokens.find((token) => token.contract === contract)!;
  const [chosen, setChosen] = useState(picks[0]!);
  const [state, setState] = useState<State>({ step: "example", answer: find(chosen).answer });
  const [customer, setCustomer] = useState<Customer | null>(null);
  const field = useId();
  const latest = useRef(0);
  const toField = useRef<HTMLInputElement>(null);
  const idField = useRef<HTMLInputElement>(null);

  const ask = async (token: string, own: Customer) => {
    const turn = ++latest.current;
    // The old address belongs to another token or customer, so it goes away before the new one is known.
    setState({ step: "asking" });
    const next = await askAddress({ token, ...own });
    if (turn !== latest.current) return;
    if ("answer" in next) return setState({ step: "own", answer: next.answer, customer: own });
    setState({ step: "failed", failure: next.failure });
    if (next.failure === "invalid_to") toField.current?.focus();
    if (next.failure === "invalid_id") idField.current?.focus();
  };

  const choose = (contract: string) => {
    setChosen(contract);
    if (customer) void ask(contract, customer);
    else setState({ step: "example", answer: find(contract).answer });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const own = { to: toField.current!.value.trim(), id: idField.current!.value.trim() };
    setCustomer(own);
    void ask(chosen, own);
  };

  const failure = state.step === "failed" ? state.failure : null;
  return (
    <section aria-label={t("answer.label")} className="border-2 border-ink bg-panel p-4 sm:p-6" data-step={state.step} data-token={chosen}>
      <label htmlFor={`${field}-token`} className="block text-note font-bold">{t("answer.token")}</label>
      <span className="relative mt-1 block">
        <select
          id={`${field}-token`}
          value={chosen}
          onChange={({ target }) => choose(target.value)}
          className={`${FIELD} cursor-pointer appearance-none truncate pr-9`}
        >
          {tokens.map(({ contract, name }) => <option key={contract} value={contract}>{`${name} (${shortAddress(contract)})`}</option>)}
        </select>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="pointer-events-none absolute top-4 right-3 size-4 fill-none stroke-ink stroke-2">
          <path d="m3 6 5 5 5-5" />
        </svg>
      </span>
      <div role="group" aria-label={t("answer.picks")} className="mt-1 flex flex-wrap items-center gap-x-5 text-note">
        {picks.map((contract) => (
          <button
            key={contract}
            type="button"
            aria-pressed={contract === chosen}
            onClick={() => choose(contract)}
            className="min-h-touch min-w-touch text-left font-bold underline aria-pressed:decoration-id aria-pressed:decoration-4"
          >
            {find(contract).name}
          </button>
        ))}
      </div>

      <div aria-live="polite" className="mt-1 border-t border-ink pt-3" data-testid="answer">
        {state.step === "asking" && <p className="text-lead font-bold">{t("answer.asking")}</p>}
        {failure && (
          <p id={`${field}-failure`} className="flex gap-3 font-bold text-no">
            <Sign verdict="unknown" />
            {t(`answer.failure.${failure}`)}
          </p>
        )}
        {state.step === "example" && <Answer answer={state.answer} customer={example} own={false} />}
        {state.step === "own" && <Answer answer={state.answer} customer={state.customer} own />}
      </div>

      <Fold title={t("answer.ownTitle")} as="h2" wideTitle className="mt-4 md:border-t md:border-rule md:pt-3">
        <form onSubmit={submit} noValidate>
          <div className="grid md:mt-2 gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <label className="grid gap-1 text-note">
              {t("answer.to")}
              <input
                ref={toField}
                name="to"
                placeholder={t("answer.toPlaceholder")}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={failure === "invalid_to"}
                aria-describedby={failure === "invalid_to" ? `${field}-failure` : undefined}
                className={`${FIELD} font-mono caret-ink placeholder:text-muted aria-invalid:border-no`}
              />
            </label>
            <label className="grid gap-1 text-note">
              {t("answer.id")}
              <input
                ref={idField}
                name="id"
                inputMode="numeric"
                placeholder={example.id}
                autoComplete="off"
                aria-invalid={failure === "invalid_id"}
                aria-describedby={failure === "invalid_id" ? `${field}-failure` : undefined}
                className={`${FIELD} font-mono caret-ink placeholder:text-muted aria-invalid:border-no`}
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={state.step === "asking"}
            className="mt-3 h-12 rounded-control bg-ink px-5 text-note font-bold text-panel hover:bg-muted disabled:bg-muted max-sm:w-full"
          >
            {t("answer.submit")}
          </button>
        </form>
      </Fold>
      <p className="mt-3 text-note text-muted">
        {t("answer.others")} <a href="#check" className="underline">{t("answer.measure")}</a>
      </p>
    </section>
  );
}

const SIGNS: Record<AddressAnswer["route"], Verdict | "plain"> = {
  direct: "tags_id",
  deposit: "plain",
  router: "plain",
  none: "rejects",
  not_measured: "unknown",
};

/** Where the button is that shows this way on testnet. */
const SHOWN_AT: Partial<Record<AddressAnswer["route"], string>> = { deposit: "#run", router: "#run-router" };

function Answer({ answer, customer: { to, id }, own }: { answer: AddressAnswer; customer: Customer; own: boolean }) {
  const { route, address, reason, evidence, call } = answer;
  const sign = SIGNS[route];
  // A way without an address and without a contract to call: it was tested, and the contract is not on this network.
  const missing = SHOWN_AT[route] !== undefined && address === null && call === null;
  return (
    <div data-route={route} data-own={own}>
      <p className={`flex items-start gap-2.5 text-lead leading-snug font-bold ${sign === "plain" ? "text-partial" : TONE[sign]}`}>
        <Sign verdict={sign} />
        {t(`answer.${route}`, { kind: address?.[0] ?? "" })}
      </p>
      {address !== null && (
        <div className="mt-2">
          {own ? <CopyCommand command={address} label={t("answer.copy")} /> : (
            <p className="font-mono text-note break-all" data-testid="address">
              {route === "direct" ? <MuxedAddress>{address}</MuxedAddress> : address}
            </p>
          )}
          <p className="mt-1 text-note text-muted">
            {!own && <b className="text-ink">{t("answer.example")} </b>}
            {t("answer.for", { to: shortAddress(to) })} <Id>{id}</Id>
          </p>
        </div>
      )}
      {missing && (
        <p className="mt-1 text-note">
          <b>{t("answer.notYet")}</b>{" "}
          <a href={SHOWN_AT[route]} className="inline-flex min-h-touch items-center font-bold underline">{t("answer.testnet")}</a>
        </p>
      )}
      <p className={`text-note ${missing ? "" : "mt-2"}`}>{reason}</p>
      {call && (
        <p className="mt-2 text-note">
          {t("answer.call", { function: call.function })} <code className="text-small break-all">{call.contract}</code>
        </p>
      )}
      {evidence && evidence.ledger !== null && (
        <p className="mt-1 text-small text-muted">{t(`answer.evidence.${evidence.kind}`, { ledger: String(evidence.ledger) })}</p>
      )}
    </div>
  );
}
