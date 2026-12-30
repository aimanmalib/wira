import { Address, StrKey, hash } from "@stellar/stellar-sdk/base";
import { deployedAddress } from "./deployed-address.js";
import { AddressError } from "./strkey.js";

/**
 * The contract that the twin factory opens for `token`.
 *
 * It is the answer of `twin_of` in `contracts/twin-factory`, computed here without a request. Pay a twin, and credit its
 * events, only at an address that comes from here or from the factory: another contract can look the same.
 */
export function twinAddress(passphrase: string, factory: string, token: string): string {
  if (!StrKey.isValidContract(factory)) throw new AddressError(`The factory must be a C address, got "${factory}"`);
  if (!StrKey.isValidContract(token)) throw new AddressError(`A token contract starts with C, got "${token}"`);
  return deployedAddress(passphrase, factory, hash(new Address(token).toScVal().toXDR()));
}
