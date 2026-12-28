import { describe, expect, it } from "vitest";
import { wira } from "./wira.js";

const C = "CA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUWDA";
const W = "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAACWJY";

describe("wira address", () => {
  it("encodes and decodes a W address", () => {
    expect(wira("address", "encode", C, "9223372036854775808")).toMatchObject({ status: 0, stdout: `${W}\n` });
    expect(wira("address", "decode", W)).toMatchObject({
      status: 0,
      stdout: `kind  W\nbase  ${C}\nid    9223372036854775808\n`,
    });
  });

  it("exits 2 on a bad address and on bad usage", () => {
    const bad = wira("address", "decode", `${W}A`);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain("Not a valid G, C, M or W address");
    expect(wira("address", "encode", C).status).toBe(2);
    expect(wira().status).toBe(2);
  });
});
