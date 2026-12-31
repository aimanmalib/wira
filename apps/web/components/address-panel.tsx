"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import type { AddressAnswer, AddressTwin } from "@wira/core";
import type { Verdict } from "@wira/core/classify";
import { shortAddress } from "@/lib/address";
import type { ExampleAnswer } from "@/lib/answers";
import { askAddress, type AskFailure } from "@/lib/ask-address";
import { payPath } from "@/lib/pay-path";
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

type PayExample = Customer & { token: string; amount: string };

interface Props {
  tokens: ExampleAnswer[];
  /** Contracts with a button of their own. The first is chosen at the start. */
  picks: string[];
  example: Customer;
  /** A payment link that works on testnet. */
  payExample: PayExample;
}

const FIELD = "h-12 w-full min-w-0 rounded-control border border-field bg-panel px-3 text-body text-ink";

/** Pick a token, and the way to pay one customer in it is there at once. */
export function AddressPanel({ tokens, picks, example, payExample }: Props) {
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
        {state.step === "example" && <Answer answer={state.answer} customer={example} own={false} token={chosen} payExample={payExample} />}
        {state.step === "own" && <Answer answer={state.answer} customer={state.customer} own token={chosen} payExample={payExample} />}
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

/** Where the page shows a way at work on testnet. */
const PLAIN_SHOWN = "#run";
const ROUTER_SHOWN = "#run-router";

const LINK = "inline-flex min-h-touch items-center font-bold underline";

interface Shown {
  customer: Customer;
  /** The visitor typed this customer. Otherwise it is the example. */
  own: boolean;
}

function Answer({ answer, customer, own, token, payExample }: Shown & { answer: AddressAnswer; token: string; payExample: PayExample }) {
  const { route, address, reason, evidence, twin } = answer;
  const sign = SIGNS[route];
  const plain = route === "deposit";
  // The event of these tokens loses the id, so the way is a contract of Wira. The others need none of them.
  const ways = plain || route === "router";
  // The visitor's own customer, on testnet, where the contracts are.
  const tryPay = payPath(own ? { ...payExample, ...customer } : payExample);
  const payable = address !== null || Boolean(twin?.address);
  return (
    <div data-route={route} data-own={own}>
      <p className={`flex items-start gap-2.5 text-lead leading-snug font-bold ${sign === "plain" ? "text-partial" : TONE[sign]}`}>
        <Sign verdict={sign} />
        {t(`answer.${route}`, { kind: address?.[0] ?? "" })}
      </p>
      {ways ? (
        <>
          <ul className="mt-2 border-b border-rule">
            {twin && <TwinWay twin={twin} customer={customer} own={own} shown={tryPay} />}
            {plain && <PlainWay answer={answer} customer={customer} own={own} />}
          </ul>
          {route === "router" && (
            <p className="mt-2 text-note">
              {t("answer.refusesPlain")} {t("answer.software")}{" "}
              <a href={ROUTER_SHOWN} className="underline">{t("answer.testnet")}</a>
            </p>
          )}
        </>
      ) : (
        <>
          {address !== null && <Payable address={address} muxed customer={customer} own={own} />}
          <p className="mt-2 text-note">{reason}</p>
        </>
      )}
      {own && payable && <PayLinkOf path={payPath({ token, ...customer, network: answer.network })} />}
      {evidence && evidence.ledger !== null && (
        <p className="mt-1 text-small text-muted">{t(`answer.evidence.${evidence.kind}`, { ledger: String(evidence.ledger) })}</p>
      )}
    </div>
  );
}

function TwinWay({ twin: { contract, address, memo }, customer, own, shown }: Shown & { twin: AddressTwin; shown: string }) {
  return (
    <li data-way="twin" className="border-t border-rule py-2.5">
      <h3 className="text-note font-bold">{t("answer.twin.title")}</h3>
      <p className="mt-0.5 text-note">{t("answer.twin.lead", { kind: customer.to.startsWith("G") ? "M" : "W" })}</p>
      {contract === null || address === null ? <NotYet href={shown} label={t("answer.twin.shown")} /> : (
        <div className="mt-2 grid gap-2 text-note">
          <p className="font-bold">{t("answer.twin.contract")}</p>
          <CopyCommand command={contract} label={t("answer.twin.copyContract")} />
          <div>
            <p className="font-bold">{t("answer.twin.address")}</p>
            <Payable address={address} muxed customer={customer} own={own} />
          </div>
          {memo && <p>{t("answer.twin.memo", { to: shortAddress(memo.address) })} <Id>{memo.memo}</Id></p>}
          <p>{t("answer.twin.never")}</p>
        </div>
      )}
    </li>
  );
}

function PlainWay({ answer: { address, call }, customer, own }: Shown & { answer: AddressAnswer }) {
  return (
    <li data-way="plain" className="border-t border-rule py-2.5">
      <h3 className="text-note font-bold">{t("answer.plain.title")}</h3>
      <p className="mt-0.5 text-note">{t("answer.plain.lead")}</p>
      {address === null ? <NotYet href={PLAIN_SHOWN} label={t("answer.testnet")} /> : <Payable address={address} customer={customer} own={own} />}
      {call && (
        <p className="mt-2 text-note">
          {t("answer.call", { function: call.function })} <code className="text-small break-all">{call.contract}</code>
        </p>
      )}
    </li>
  );
}

/** The link to send to this customer. It is on the site that the visitor is on. */
function PayLinkOf({ path }: { path: string }) {
  return (
    <div className="mt-3 border-t border-rule pt-3">
      <h3 className="mb-2 text-note font-bold">{t("pay.link.title")}</h3>
      <CopyCommand command={`${window.location.origin}${path}`} label={t("pay.link.copy")} />
      <a href={path} className={`${LINK} text-note`}>{t("pay.link.open")}</a>
    </div>
  );
}

function NotYet({ href, label }: { href: string; label: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-note">
      <span>{t("answer.notYet")}</span> <a href={href} className={LINK}>{label}</a>
    </p>
  );
}

/** An address that can be paid, with the customer it stands for. The one of the example has no button to copy it. */
function Payable({ address, muxed = false, customer: { to, id }, own }: Shown & { address: string; muxed?: boolean }) {
  return (
    <div className="mt-2">
      {own ? <CopyCommand command={address} label={t("answer.copy")} /> : (
        <p className="font-mono text-note break-all text-balance" data-testid="address">{muxed ? <MuxedAddress>{address}</MuxedAddress> : address}</p>
      )}
      <p className="mt-1 text-note text-muted">
        {!own && <b className="text-ink">{t("answer.example")} </b>}
        {t("answer.for", { to: shortAddress(to) })} <Id>{id}</Id>
      </p>
    </div>
  );
}
