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
