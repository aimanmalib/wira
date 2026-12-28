import { StrKey } from "@stellar/stellar-sdk/base";

/**
 * Address kinds a token transfer can name.
 *
 * G: account, C: contract, M: account plus a 64-bit id, W: contract plus a 64-bit id (CAP-84).
 */
export type AddressKind = "G" | "C" | "M" | "W";

export interface PlainAddress {
  kind: "G" | "C";
  address: string;
}

export interface MuxedAddress {
  kind: "M" | "W";
  address: string;
  /** The G or C address that holds the funds. */
  base: string;
  /** Unsigned 64-bit id. Kept as bigint: ids above 2^53 are valid. */
  id: bigint;
}

export type ParsedAddress = PlainAddress | MuxedAddress;

export class AddressError extends Error {
  override readonly name = "AddressError";
}

const KEY_BYTES = 32;
const ID_BYTES = 8;
const MAX_ID = 2n ** 64n - 1n;

/** Accepts a decimal string or bigint. Numbers are refused because they lose precision above 2^53. */
export function parseMuxedId(value: string | bigint): bigint {
  if (typeof value === "string" && !/^[0-9]+$/.test(value)) {
    throw new AddressError(`Muxed id must be a decimal integer, got "${value}"`);
  }
  const id = BigInt(value);
  if (id < 0n || id > MAX_ID) {
    throw new AddressError(`Muxed id must fit in an unsigned 64-bit integer, got ${id}`);
  }
  return id;
}

/** Turns G + id into M, or C + id into W. */
export function encodeMuxed(base: string, id: string | bigint): string {
  const muxedId = parseMuxedId(id);
  if (StrKey.isValidEd25519PublicKey(base)) {
    return StrKey.encodeMed25519PublicKey(pack(StrKey.decodeEd25519PublicKey(base), muxedId));
  }
  if (StrKey.isValidContract(base)) {
    return StrKey.encodeMuxedContract(pack(StrKey.decodeContract(base), muxedId));
  }
  throw new AddressError(`Expected a G or C address, got "${base}"`);
}

/** Parses any G, C, M or W address. Throws AddressError on anything else. */
export function parseAddress(address: string): ParsedAddress {
  if (StrKey.isValidEd25519PublicKey(address)) return { kind: "G", address };
  if (StrKey.isValidContract(address)) return { kind: "C", address };
  if (StrKey.isValidMed25519PublicKey(address)) {
    const { key, id } = unpack(StrKey.decodeMed25519PublicKey(address));
    return { kind: "M", address, base: StrKey.encodeEd25519PublicKey(key), id };
  }
  if (StrKey.isValidMuxedContract(address)) {
    const { key, id } = unpack(StrKey.decodeMuxedContract(address));
    return { kind: "W", address, base: StrKey.encodeContract(key), id };
  }
  throw new AddressError(`Not a valid G, C, M or W address: "${address}"`);
}

/** SEP-23 payload for both muxed kinds: 32 key bytes, then the id as big-endian uint64. */
function pack(key: Uint8Array, id: bigint): Uint8Array {
  const raw = new Uint8Array(KEY_BYTES + ID_BYTES);
  raw.set(key, 0);
  new DataView(raw.buffer).setBigUint64(KEY_BYTES, id);
  return raw;
}

function unpack(raw: Uint8Array): { key: Uint8Array; id: bigint } {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  return { key: raw.slice(0, KEY_BYTES), id: view.getBigUint64(KEY_BYTES) };
}
