import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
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

describe("wira address --token", () => {
  const { sample_token, receiver } = deployment;
  const question = ["address", "--token", sample_token.contract, "--to", receiver.contract, "--id", "7"];

  it("prints the way, and an address only where there is one", () => {
    const onTestnet = wira(...question, "--network", "testnet");
    expect(onTestnet.status).toBe(0);
    expect(onTestnet.stdout).toMatch(/^route {5}deposit\naddress {3}C[A-Z2-7]{55}\nnetwork {3}testnet\n/);
    expect(onTestnet.stdout).toContain(`call      sweep of ${deployment.deposit_factory.contract}`);
    expect(onTestnet.stdout).toContain(`twin      ${deployment.sample_twin.contract}\n  to      W`);
    const toAccount = wira(...question.map((part) => (part === receiver.contract ? deployment.deployer : part)), "--network", "testnet");
    expect(toAccount.stdout).toContain(`  or      ${deployment.deployer} with the memo 7\n`);
    expect(wira(...question).stdout).toMatch(/^route {5}not_measured\naddress {3}none\nnetwork {3}mainnet\n/);
  });

  it("exits 2 on a wrong or missing part, and on a flag that encode would ignore", () => {
    expect(wira(...question.slice(0, 5)).stderr).toContain("needs --token, --to and --id");
    expect(wira(...question.slice(0, 6), "18446744073709551616").status).toBe(2);
    expect(wira(...question, "--network", "futurenet").stderr).toContain('Unknown network "futurenet"');
    const encode = wira("address", "encode", C, "7", "--network", "testnet");
    expect(encode.status).toBe(2);
    expect(encode.stderr).toContain("does not take --network");
  });
});
