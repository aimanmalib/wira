import { Address, StrKey, hash, xdr } from "@stellar/stellar-sdk/base";
import { AddressError, parseAddress, parseMuxedId } from "./strkey.js";

/**
 * The plain address that the deposit factory gives to one customer id of `base`.
 *
 * It is the answer of `address_of` in `contracts/deposit-factory`, computed here without a request. Money sent to it can
 * only be moved on by that factory, on the network of `passphrase`, and only in a token that lets a contract send its
 * own balance: one that `atlas/routes.json` lists with the way "deposit".
 */
export function depositAddress(passphrase: string, factory: string, base: string, id: string | bigint): string {
  const customer = parseMuxedId(id);
  if (!StrKey.isValidContract(factory)) throw new AddressError(`The factory must be a C address, got "${factory}"`);
  if ("id" in parseAddress(base)) throw new AddressError(`Expected a G or C address, got "${base}"`);
  if (base === factory) throw new AddressError("The factory cannot be the base address of a deposit");

  const tail = new Uint8Array(8);
  new DataView(tail.buffer).setBigUint64(0, customer);
  const salt = hash(Buffer.concat([new Address(base).toScVal().toXDR(), tail]));
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(Buffer.from(passphrase)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({ address: new Address(factory).toScAddress(), salt }),
      ),
    }),
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}
