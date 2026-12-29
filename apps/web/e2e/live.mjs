// Checks one token through the running site and the real mainnet endpoints, in the two browsers of the test suite.
//   node e2e/live.mjs [address of the site] [token] [folder for screenshots]
import { chromium, devices, webkit } from "@playwright/test";

const [
  site = "http://127.0.0.1:3000",
  contract = "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN",
  folder,
] = process.argv.slice(2);
const browsers = [
  ["webkit-iphone13", webkit, devices["iPhone 13"]],
  ["chromium-1440", chromium, { viewport: { width: 1440, height: 900 } }],
];

for (const [name, engine, options] of browsers) {
  const browser = await engine.launch();
  const page = await browser.newPage(options);
  await page.goto(site);
  if (folder) await page.screenshot({ path: `${folder}/${name}-first.png` });
  await page.locator("input[name=token]").fill(contract);
  const started = Date.now();
  await page.locator("button[type=submit]").click();
  await page.locator("[data-step=done], [data-step=failed]").waitFor({ timeout: 45_000 });
  const verdict = async (kind) => page.locator(`[data-verdict-${kind}]`).getAttribute(`data-verdict-${kind}`, { timeout: 1000 });
  console.log(`${name}: W ${await verdict("w")}, M ${await verdict("m")}, ${Date.now() - started} ms`);
  if (folder) {
    await page.locator("[data-step] summary").first().click();
    await page.locator("#atlas summary").first().click();
    await page.screenshot({ path: `${folder}/${name}-full.png`, fullPage: true });
  }
  await browser.close();
}
