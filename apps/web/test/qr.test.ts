import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { qrModules, qrPath } from "../lib/qr";

const CODES = {
  CBXJ4S3MZR7665IGBE6VFWXVZWIWT6Y5FZYVXDIOWBLCDBFCEX6K4UMR: "C",
  MBFRJUZISH7UKZSOSS6L6URCU553MMFTL2ATHVPWS3ZUJVYPY7ICUAAAAAAAAAAAECJ24C: "M",
};

// Hashes of the modules that `qrcode` 1.5.4 draws for these addresses with version 4, correction M and mask 0.
const DRAWN = { C: "0c76c0ac38abbc6db9ca5efae87ffa78eaee50924854d46c274714c001c553d1", M: "7a7319d667a2b0ddef7cf216afdc77030e3e7ee326daf527fd8a077b22d050ae" };

it.each(Object.entries(CODES))("draws %s as another library does", (address, kind) => {
  const rows = qrModules(address).map((row) => row.map((dark) => (dark ? "1" : "0")).join(""));
  expect(rows).toHaveLength(33);
  expect(createHash("sha256").update(rows.join("\n")).digest("hex")).toBe(DRAWN[kind as keyof typeof DRAWN]);
});

it("draws one square for each dark module, and refuses a text that does not fit", () => {
  const [address] = Object.keys(CODES) as [string];
  expect(qrPath(address).path.match(/M/g)).toHaveLength(qrModules(address).flat().filter(Boolean).length);
  expect(() => qrModules("A".repeat(91))).toThrow("No QR code");
  expect(() => qrModules("lower case")).toThrow("No QR code");
});
