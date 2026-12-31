/** The released build of the wallet in a full Chromium, for the scripts in this folder. */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

/** The unpacked release, or an error when it is not the build that was named. */
export async function unpackWallet(build, folder) {
  const answer = await fetch(build.url, { signal: AbortSignal.timeout(120_000) });
  if (!answer.ok) throw new Error(`the release answered ${answer.status}`);
  const zip = Buffer.from(await answer.arrayBuffer());
  const sha256 = createHash("sha256").update(zip).digest("hex");
  if (sha256 !== build.sha256) throw new Error(`the build has the hash ${sha256}`);
  writeFileSync(join(folder, "wallet.zip"), zip);
  const extension = join(folder, "extension");
  execFileSync("unzip", ["-q", join(folder, "wallet.zip"), "-d", extension]);
  return extension;
}

/**
 * A browser with the wallet on testnet. `onStep` hears the name of each step. During "import" nothing may be captured or
 * printed, because Playwright repeats what it typed in its messages.
 */
export async function openWallet(extension, words, onStep) {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    colorScheme: "light",
    viewport: { width: 400, height: 640 },
    deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  try {
    context.setDefaultTimeout(30_000);
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const home = `chrome-extension://${worker.url().split("/")[2]}/index.html`;
    const page = await context.newPage();

    onStep("import");
    const password = `Aa1-${randomBytes(12).toString("hex")}`;
    await page.goto(home);
    await page.getByText("Import wallet").click();
    await page.locator("#new-password-input").fill(password);
    await page.locator("#confirm-password-input").fill(password);
    await page.locator("#termsOfUse-input").check({ force: true });
    await page.getByText("Confirm").click();
    for (const [i, word] of words.split(" ").entries()) await page.locator(`#MnemonicPhrase-${i + 1}`).fill(word);
    await page.getByRole("button", { name: "Import" }).click();
    await page.getByText("You’re all set!").waitFor();
    context.setDefaultTimeout(15_000);

    onStep("choose testnet");
    await page.goto(`${home}#/`);
    await page.getByTestId("account-chip").click();
    await page.getByTestId("account-sheet-settings").click();
    await page.getByTestId("settings-network-link").click();
    await page.getByTestId("network-settings-select").selectOption("Test Net");
    await page.getByTestId("BackButton").click();
    await page.getByTestId("settings-network-link").waitFor();
    await page.getByTestId("BackButton").click();
    await page.getByTestId("account-view").waitFor();

    return { context, page, home };
  } catch (error) {
    await context.close();
    throw error;
  }
}
