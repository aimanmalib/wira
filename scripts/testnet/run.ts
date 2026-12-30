import { ContractNotFoundError, errorMessage, readContract, type RpcPool } from "@wira/core";
import type { Deployed } from "./files.js";

/** The mock tokens and XLM all have 7 decimals. */
const DECIMALS = 7;

export const step = (text: string) => console.log(`\n${text}`);
export const show = (label: string, value: string) => console.log(`  ${label.padEnd(12)} ${value}`);

/** An amount in the smallest unit, or a fee in stroops, as a decimal number. */
export function units(amount: bigint): string {
  const digits = String(amount).padStart(DECIMALS + 1, "0");
  return `${digits.slice(0, -DECIMALS)}.${digits.slice(-DECIMALS)}`;
}

/** Throws unless the contract is on the network and runs the recorded build. */
export async function expectBuild(pool: RpcPool, { contract, wasm_hash }: Pick<Deployed, "contract" | "wasm_hash">): Promise<void> {
  let published;
  try {
    published = await readContract(pool, contract);
  } catch (error) {
    if (!(error instanceof ContractNotFoundError)) throw error;
    throw new Error("the contracts are gone, so testnet was reset. Run: npm run deploy:testnet");
  }
  if (published.wasm_hash !== wasm_hash) throw new Error(`${contract} runs other code than ${wasm_hash}`);
}

/** Runs a script. Only the message of an error is printed, never the objects behind it. */
export async function run(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error) {
    console.error(`Failed: ${errorMessage(error)}`);
    process.exitCode = 1;
  }
}
