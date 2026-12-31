import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WasmError, readWasm } from "../src/wasm.js";

const build = (name: string) => readFileSync(new URL(`../../../fixtures/own-wasm/${name}.wasm`, import.meta.url));

describe("reading a contract build", () => {
  it("says that a plain destination refuses the address", () => {
    expect(readWasm(build("sample_legacy_token"))).toEqual({
      static: { transfer_params: ["address", "address", "i128"], to_type: "address", sep41_shape: true },
      parameter: "to",
      verdict: "rejects_static",
      basis: "spec",
    });
  });

  it("says that a muxed destination takes it, and never that the id is kept", () => {
    expect(readWasm(build("sample_muxed_token"))).toEqual({
      static: { transfer_params: ["address", "muxed_address", "i128"], to_type: "muxed_address", sep41_shape: true },
      parameter: "to_muxed",
      verdict: "accepts_static",
      basis: "spec",
    });
  });

  it.each([
    ["a contract without a transfer", () => build("omnibus_demo"), "no transfer with a destination"],
    // `pay` of the router takes four values, so under the other name it is not the transfer of a token.
    ["a transfer of another shape", () => routerWithTransfer(), "transfer(address, address, muxed_address, i128) is not"],
    ["a text file", () => Buffer.from("not a contract build"), "Not a contract build with a spec"],
    ["an empty file", () => Buffer.alloc(0), "Not a contract build with a spec"],
    ["code without a spec", () => Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]), "Not a contract build with a spec"],
    ["a file that was cut off", () => build("sample_muxed_token").subarray(0, 3100), "Not a contract build with a spec"],
  ])("refuses %s", (_, code, message) => {
    expect(() => readWasm(code())).toThrow(WasmError);
    expect(() => readWasm(code())).toThrow(message);
  });
});

/** A build that holds nothing but the router's spec, with its function `pay` named `transfer`. */
function routerWithTransfer(): Buffer {
  const router = build("router");
  const name = Buffer.from("contractspecv0");
  const spec = router.subarray(router.indexOf(name) + name.length).toString("latin1");
  const renamed = spec.replace("\0\0\0\x03pay\0", "\0\0\0\x08transfer");
  expect(renamed).toHaveLength(spec.length + 4);
  // The next section of the router starts after the length that its own header gives.
  const length = sectionLength(router, router.indexOf(name) - 1) - 1 - name.length + 4;
  const body = Buffer.concat([Buffer.from([name.length]), name, Buffer.from(renamed, "latin1").subarray(0, length)]);
  const size = Buffer.from([(body.length & 0x7f) | 0x80, body.length >> 7]);
  return Buffer.concat([Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 0]), size, body]);
}

/** The two-byte LEB128 length in front of a section body. */
function sectionLength(code: Buffer, body: number): number {
  return (code[body - 2]! & 0x7f) + (code[body - 1]! << 7);
}
