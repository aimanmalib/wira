import {
  AddressQuestionError, answerAddress, customerCall, isAmount, type AddressAnswer, type AddressFailure, type AddressSources, type CustomerCall,
} from "@wira/core";
import { site } from "./site";
import { displaySymbol } from "./token-name";

/** What a payment link says, as it was typed. */
export interface PayLink {
  token: string;
  to: string;
  id: string;
  /** Empty when the payer chooses. */
  amount: string;
  network: string;
}

export type PayView =
  | { state: "empty" }
  | { state: "wrong"; link: PayLink; failure: AddressFailure | "invalid_amount" }
  | { state: "ready"; link: PayLink; answer: AddressAnswer; name: string; testToken: boolean; call: CustomerCall | null };

type Query = Record<string, string | string[] | undefined>;

/** Reads a payment link. Nothing in it is trusted: the answer comes from the same function as /api/address. */
export function readPayLink(sources: AddressSources, query: Query): PayView {
  const value = (name: string) => [query[name] ?? ""].flat()[0]!.trim();
  const typed = { token: value("token"), to: value("to"), id: value("id"), amount: value("amount") };
  if (Object.values(typed).every((text) => text === "")) return { state: "empty" };
  const link = { ...typed, network: value("network") || networkOf(sources, typed.token) };
  if (link.amount !== "" && !isAmount(link.amount)) return { state: "wrong", link, failure: "invalid_amount" };
  try {
    const answer = answerAddress(sources, link);
    const known = sources.get(link.network)!;
    const { sample_token, sample_muxed_token } = known.deployment ?? {};
    return {
      state: "ready",
      link,
      answer,
      name: displaySymbol(known.measured.find(({ record }) => record.contract === link.token)?.record.symbol ?? null),
      testToken: [sample_token?.contract, sample_muxed_token?.contract].includes(link.token),
      call: site.pay.networks.includes(link.network) ? customerCall(answer, link.token) : null,
    };
  } catch (error) {
    if (!(error instanceof AddressQuestionError)) throw error;
    return { state: "wrong", link, failure: error.code };
  }
}

/** A C address does not say which network it is on, so a token that was measured on one of them belongs there. */
function networkOf(sources: AddressSources, token: string): string {
  const found = [...sources].find(([, { measured }]) => measured.some(({ record }) => record.contract === token));
  return found?.[0] ?? "mainnet";
}
