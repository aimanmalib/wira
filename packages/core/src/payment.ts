/**
 * One payment to one customer, from an account that signs somewhere else. The pay page runs this in the browser, so
 * nothing here needs Node.
 */
import { Address, nativeToScVal, scValToNative } from "@stellar/stellar-sdk/base";
import type { AddressAnswer } from "./address-answer.js";
import { idEvent } from "./id-event.js";
import type { TestnetClient } from "./testnet-client.js";

/** The call that pays a customer and leaves the number in the event. */
export interface CustomerCall {
  /** The contract whose `transfer` is called: the token, or its twin. */
  contract: string;
  through: "token" | "twin";
  /** M or W address with the customer number. */
  to: string;
}

export interface CustomerPayment extends CustomerCall {
  token: string;
  id: string;
  /** As a person writes it, such as "1.5". */
  amount: string;
}

/** Read from the event of the payment. */
export interface PaidCustomer {
  id: string;
  amount: string;
  tx: string;
}

/**
 * `unnamed` comes after the money moved. The others come before anything is signed:
 * no account on the network, not enough of the token, more decimals than the token has.
 */
export type PaymentFailure = "unfunded" | "balance" | "decimals" | "unnamed";

export class PaymentError extends Error {
  override readonly name = "PaymentError";
  constructor(readonly code: PaymentFailure, message: string) {
    super(message);
  }
}

/** The call for this answer, or null when no contract on the network can name the customer in one payment. */
export function customerCall({ route, address, twin }: AddressAnswer, token: string): CustomerCall | null {
  if (route === "direct" && address !== null) return { contract: token, through: "token", to: address };
  if (twin?.contract && twin.address) return { contract: twin.contract, through: "twin", to: twin.address };
  return null;
}

const AMOUNT = /^(\d{1,30})(?:\.(\d{1,30}))?$/;

/** A number above zero, with a point for the decimals. */
export const isAmount = (text: string): boolean => AMOUNT.test(text) && /[1-9]/.test(text);

/** The amount in the smallest unit, or null when the token has fewer decimals than that. */
export function toUnits(amount: string, decimals: number): bigint | null {
  const [, whole, fraction = ""] = AMOUNT.exec(amount) ?? [];
  if (whole === undefined) return null;
  const digits = fraction.replace(/0+$/, "");
  return digits.length > decimals ? null : BigInt(whole + digits.padEnd(decimals, "0"));
}

export function fromUnits(units: string, decimals: number): string {
  const digits = units.padStart(decimals + 1, "0");
  const at = digits.length - decimals;
  const fraction = digits.slice(at).replace(/0+$/, "");
  return fraction === "" ? digits.slice(0, at) : `${digits.slice(0, at)}.${fraction}`;
}

const address = (value: string) => new Address(value).toScVal();
const i128 = (value: bigint) => nativeToScVal(value, { type: "i128" });

async function unitsOf(client: TestnetClient, token: string, amount: string): Promise<{ units: bigint; decimals: number }> {
  const decimals = Number(scValToNative(await client.read(token, "decimals")));
  const units = toUnits(amount, decimals);
  if (units === null) throw new PaymentError("decimals", `This token has ${decimals} decimals`);
  return { units, decimals };
}

/** Pays the customer from the account of `client`, and returns what the event says. */
export async function payCustomer(client: TestnetClient, payment: CustomerPayment): Promise<PaidCustomer> {
  const { token, contract, to, id, amount } = payment;
  const from = address(client.signer.address);
  if (!(await client.exists())) throw new PaymentError("unfunded", "This account is not on the network");
  const { units, decimals } = await unitsOf(client, token, amount);
  if (BigInt(scValToNative(await client.read(token, "balance", from))) < units) {
    throw new PaymentError("balance", "This account holds less of the token than that");
  }
  const paid = await client.call(contract, "transfer", from, address(to), i128(units));
  const event = idEvent(paid, contract, "transfer");
  if (event?.id !== id || event.amount !== String(units)) {
    throw new PaymentError("unnamed", `Transaction ${paid.txHash} does not name the customer`);
  }
  return { id: event.id, amount: fromUnits(event.amount, decimals), tx: paid.txHash };
}

/** Gives the account of `client` some of a test token that anyone can mint, and creates the account if it has to. */
export async function mintTestToken(client: TestnetClient, token: string, amount: string): Promise<void> {
  await client.fund();
  const { units } = await unitsOf(client, token, amount);
  await client.call(token, "mint", address(client.signer.address), i128(units));
}
