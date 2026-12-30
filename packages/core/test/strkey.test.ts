import { describe, expect, it } from "vitest";
import { AddressError, encodeMuxed, parseAddress, parseMuxedId } from "../src/strkey.js";

// Vectors from SEP-23 v1.4.0, "Test cases":
// https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0023.md
const G = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const C = "CA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUWDA";

const VALID_MUXED = [
  { kind: "M", base: G, id: 0n, address: "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUQ" },
  { kind: "M", base: G, id: 2n ** 63n, address: "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAAAJLK" },
  { kind: "W", base: C, id: 0n, address: "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAAAWWC" },
  { kind: "W", base: C, id: 2n ** 63n, address: "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAACWJY" },
] as const;

const INVALID = [
  ["G: 5 byte payload", "GAAAAAAAACGC6"],
  ["G: length 1 mod 8", "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZA"],
  ["G: 36 bytes", "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUACUSI"],
  ["G: unknown algorithm", "G47QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVP2I"],
  ["M: trailing bit set", "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUR"],
  ["M: length 6 mod 8", "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAAAJLKA"],
  ["M: 44 bytes", "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAAAAV75I"],
  ["M: unknown algorithm", "M47QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUQ"],
  ["M: padding", "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUK==="],
  ["M: checksum", "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUO"],
  ["W: trailing bit set", "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAAAWWD"],
  ["W: length 6 mod 8", "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAAAWWCA"],
  ["W: 44 bytes", "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAAAAIOUI"],
  ["W: unknown algorithm", "W47QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAADXHW"],
  ["W: checksum", "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAAAWWA"],
] as const;

describe("SEP-23 valid vectors", () => {
  it.each(VALID_MUXED)("decodes $kind with id $id", ({ kind, base, id, address }) => {
    expect(parseAddress(address)).toEqual({ kind, address, base, id });
  });

  it.each(VALID_MUXED)("encodes $kind with id $id", ({ base, id, address }) => {
    expect(encodeMuxed(base, id)).toBe(address);
    expect(encodeMuxed(base, id.toString())).toBe(address);
  });

  it("parses plain G and C addresses", () => {
    expect(parseAddress(G)).toEqual({ kind: "G", address: G });
    expect(parseAddress(C)).toEqual({ kind: "C", address: C });
  });
});

describe("SEP-23 invalid vectors", () => {
  it.each(INVALID)("rejects %s", (_name, address) => {
    expect(() => parseAddress(address)).toThrow(AddressError);
  });
});

describe("random addresses", () => {
  const CASES = 1_000;
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  /** First byte of each kind, from SEP-23: the letter's base32 value, shifted left by three bits. */
  const versionByte = (kind: string) => ALPHABET.indexOf(kind) << 3;

  /** A second encoder, written from SEP-23 without the SDK: version, payload, CRC16-XModem (low byte first), base32. */
  function strkey(kind: string, payload: Uint8Array): string {
    const body = [versionByte(kind), ...payload];
    let crc = 0;
    for (const byte of body) {
      crc ^= byte << 8;
      for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
    const bits = [...body, crc & 0xff, crc >> 8].map((byte) => byte.toString(2).padStart(8, "0")).join("");
    return (bits.match(/.{1,5}/g) ?? []).map((five) => ALPHABET[parseInt(five.padEnd(5, "0"), 2)]).join("");
  }

  /** mulberry32 with a fixed seed: every run sees the same cases. */
  function randomInts(seed: number) {
    return (below: number) => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % below;
    };
  }

  it.each([
    ["G", "M"],
    ["C", "W"],
  ])(`${CASES} random %s addresses and ids give the %s address of SEP-23, and come back`, (plain, muxed) => {
    const random = randomInts(23);
    for (let i = 0; i < CASES; i++) {
      const key = Uint8Array.from({ length: 32 }, () => random(256));
      const idBytes = Uint8Array.from({ length: 8 }, () => random(256));
      const id = idBytes.reduce((sum, byte) => sum * 256n + BigInt(byte), 0n);
      const base = strkey(plain, key);
      const address = encodeMuxed(base, id);
      expect(address).toBe(strkey(muxed, Uint8Array.from([...key, ...idBytes])));
      expect(parseAddress(address)).toEqual({ kind: muxed, address, base, id });

      const at = random(address.length);
      const wrong = ALPHABET[(ALPHABET.indexOf(address[at]!) + 1 + random(31)) % 32];
      const typo = address.slice(0, at) + wrong + address.slice(at + 1);
      expect(() => parseAddress(typo), `${address} with "${wrong}" at ${at}`).toThrow(AddressError);
    }
  });
});

describe("muxed ids", () => {
  it("round-trips the largest id for both kinds", () => {
    const max = 2n ** 64n - 1n;
    for (const base of [G, C]) {
      expect(parseAddress(encodeMuxed(base, max))).toMatchObject({ base, id: max });
    }
  });

  it.each(["", "-1", "1.5", "0x10", " 7", (2n ** 64n).toString()])("rejects id %j", (id) => {
    expect(() => parseMuxedId(id)).toThrow(AddressError);
  });

  it("rejects bigints outside uint64", () => {
    expect(() => parseMuxedId(-1n)).toThrow(AddressError);
    expect(() => parseMuxedId(2n ** 64n)).toThrow(AddressError);
  });

  it("refuses to mux an address that is already muxed", () => {
    expect(() => encodeMuxed(VALID_MUXED[0].address, 1n)).toThrow(AddressError);
    expect(() => encodeMuxed(VALID_MUXED[2].address, 1n)).toThrow(AddressError);
  });
});
