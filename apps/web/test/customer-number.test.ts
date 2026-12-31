import { describe, expect, it } from "vitest";
import { customerNumber } from "../lib/customer-number";

describe("a customer number that a visitor types", () => {
  it.each([["0", 0n], ["1042", 1042n], [" 7 ", 7n], ["007", 7n], ["18446744073709551615", 2n ** 64n - 1n]])("takes %j", (typed, number) => {
    expect(customerNumber(typed)).toBe(number);
  });
  it.each(["", "-1", "1.5", "1e3", "0x10", "ten", "18446744073709551616", "1".repeat(21)])("refuses %j", (typed) => {
    expect(customerNumber(typed)).toBeNull();
  });
});
