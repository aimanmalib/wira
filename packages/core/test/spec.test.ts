import { contract, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { readTransferSpec } from "../src/spec.js";

type Type = xdr.ScSpecTypeDef;
const T = xdr.ScSpecTypeDef;
const address = T.scSpecTypeAddress();
const muxed = T.scSpecTypeMuxedAddress();
const i128 = T.scSpecTypeI128();

/** Real SDK objects, as `Spec.funcs()` returns them for a contract read from the network. */
function funcs(...functions: [name: string, params: [string, Type][]][]) {
  const entries = functions.map(([name, params]) =>
    xdr.ScSpecEntry.scSpecEntryFunctionV0(
      new xdr.ScSpecFunctionV0({
        doc: "",
        name,
        inputs: params.map(([param, type]) => new xdr.ScSpecFunctionInputV0({ doc: "", name: param, type })),
        outputs: [],
      }),
    ),
  );
  return new contract.Spec(entries).funcs();
}

const transfer = (...types: Type[]) =>
  funcs(["transfer", types.map((type, i): [string, Type] => [`p${i}`, type])]);

describe("readTransferSpec", () => {
  it("reads a plain address destination", () => {
    expect(readTransferSpec(transfer(address, address, i128))).toEqual({
      transfer_params: ["address", "address", "i128"],
      to_type: "address",
      sep41_shape: true,
    });
  });

  it("finds the destination by position, whatever its name", () => {
    const spec = funcs(
      ["balance", [["id", address]]],
      ["transfer_from", [["spender", address], ["from", address], ["to", address], ["amount", i128]]],
      ["transfer", [["from", address], ["to_muxed", muxed], ["amount", i128]]],
    );
    expect(readTransferSpec(spec)).toEqual({
      transfer_params: ["address", "muxed_address", "i128"],
      to_type: "muxed_address",
      sep41_shape: true,
    });
  });

  it.each([
    ["an extra parameter", [address, address, i128, T.scSpecTypeU64()]],
    ["a missing amount", [address, address]],
    ["an unsigned amount", [address, address, T.scSpecTypeU128()]],
    ["a muxed sender", [muxed, address, i128]],
    ["an optional destination", [address, T.scSpecTypeOption(new xdr.ScSpecTypeOption({ valueType: address })), i128]],
  ] satisfies [string, Type[]][])("is not SEP-41 with %s", (_name, types) => {
    expect(readTransferSpec(transfer(...types)).sep41_shape).toBe(false);
  });

  it("names a composite type by its kind", () => {
    const option = T.scSpecTypeOption(new xdr.ScSpecTypeOption({ valueType: address }));
    expect(readTransferSpec(transfer(address, option, i128))).toMatchObject({
      transfer_params: ["address", "option", "i128"],
      to_type: "other",
    });
  });

  it("reports a contract without transfer", () => {
    expect(readTransferSpec(funcs(["balance", [["id", address]]]))).toEqual({
      transfer_params: [],
      to_type: null,
      sep41_shape: false,
    });
  });
});
