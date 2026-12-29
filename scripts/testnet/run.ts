import { errorMessage } from "@wira/core";

/** Runs a script. Only the message of an error is printed, never the objects behind it. */
export async function run(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error) {
    console.error(`Failed: ${errorMessage(error)}`);
    process.exitCode = 1;
  }
}
