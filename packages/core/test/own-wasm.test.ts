import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { Spec } from "@stellar/stellar-sdk/contract";
import { describe, expect, it } from "vitest";
import { field, toPlain } from "../src/json.js";
import { readTransferSpec } from "../src/spec.js";

const dir = new URL("../../../fixtures/own-wasm/", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, dir));

/** Exported functions with their parameter names and types, for example `pay: { token: "address", … }`. */
function functions(file: string) {
  const funcs = toPlain(Spec.fromWasm(read(file)).funcs());
  if (!Array.isArray(funcs)) throw new Error(`${file} has no functions in its spec`);
  return Object.fromEntries(
    funcs.map((f) => {
      const inputs = field(f, "inputs");
      const params = Array.isArray(inputs) ? inputs : [];
      return [field(f, "name"), Object.fromEntries(params.map((p) => [field(p, "name"), field(p, "type")]))];
    }),
  );
}

describe("the built contracts in fixtures/own-wasm", () => {
  it("match SHA256SUMS, with no file left out", () => {
    const listed = read("SHA256SUMS")
      .toString()
      .trim()
      .split("\n")
      .map((line) => line.split(/\s+/) as [string, string]);
    expect(listed.map(([, file]) => file).sort()).toEqual(
      readdirSync(dir).filter((file) => file.endsWith(".wasm")).sort(),
    );
    expect(listed).toHaveLength(8);
    for (const [sum, file] of listed) {
      expect(createHash("sha256").update(read(file)).digest("hex"), file).toBe(sum);
    }
  });

  it("router: pay is the only function, and its destination is muxed", () => {
    expect(functions("router.wasm")).toEqual({
      pay: { token: "address", from: "address", to: "muxed_address", amount: "i128" },
    });
  });

  it("sample token: a standard transfer to a plain address", () => {
    const spec = Spec.fromWasm(read("sample_legacy_token.wasm"));
    expect(readTransferSpec(spec.funcs())).toMatchObject({ to_type: "address", sep41_shape: true });
  });

  it("sample token after the change: only the destination of transfer differs, in type and name", () => {
    const before = functions("sample_legacy_token.wasm");
    const after = functions("sample_muxed_token.wasm");
    expect(after).toEqual({ ...before, transfer: { from: "address", to_muxed: "muxed_address", amount: "i128" } });
    expect(before["transfer"]).toEqual({ from: "address", to: "address", amount: "i128" });
  });

  it("deposit factory: anyone can ask for an address and empty it, and nothing takes a destination for the money", () => {
    expect(functions("deposit_factory.wasm")).toEqual({
      __constructor: { deposit_wasm: { bytes_n: { n: 32 } } },
      address_of: { to: "muxed_address" },
      sweep: { token: "address", to: "muxed_address" },
    });
    expect(functions("deposit.wasm")).toEqual({
      __constructor: { factory: "address", owner: "address" },
      flush: { token: "address" },
    });
  });

  it("twin: a transfer with the name that wallets look for, and no allowance or burn", () => {
    expect(functions("twin.wasm")).toEqual({
      __constructor: { token: "address" },
      token: {},
      transfer: { from: "address", to_muxed: "muxed_address", amount: "i128" },
      balance: { id: "address" },
      decimals: {},
      name: {},
      symbol: {},
    });
    expect(functions("twin_factory.wasm")).toEqual({
      __constructor: { twin_wasm: { bytes_n: { n: 32 } } },
      twin_of: { token: "address" },
      open: { token: "address" },
    });
  });

  it("demo recipient: nothing but a version", () => {
    expect(functions("omnibus_demo.wasm")).toEqual({ version: {} });
  });
});
