// Presses a testnet button on the running site in the two browsers of the test suite at the same moment. One of them has
// to wait for the other. Each run is a real testnet payment and counts towards the hourly limit of the site.
//   node e2e/live-run.mjs [address of the site] [folder for screenshots] [run | run-router]
import { chromium, devices, webkit } from "@playwright/test";

const [site = "http://127.0.0.1:3000", folder, id = "run"] = process.argv.slice(2);
const browsers = [
  ["webkit-iphone13", webkit, devices["iPhone 13"]],
  ["chromium-1440", chromium, { viewport: { width: 1440, height: 900 } }],
];

const visits = await Promise.all(
  browsers.map(async ([name, engine, options]) => {
    const browser = await engine.launch();
    const page = await browser.newPage(options);
    await page.goto(site, { waitUntil: "networkidle" });
    return { name, browser, page, run: page.locator(`#${id}`) };
  }),
);
console.log("ready");

const started = Date.now();
const results = await Promise.all(
  visits.map(async ({ name, browser, page, run }) => {
    const log = (text) => console.log(`${name} ${((Date.now() - started) / 1000).toFixed(1)} s: ${text}`);
    await run.getByRole("button").click({ timeout: 60_000 });
    let last = "";
    let phase = "running";
    while (phase === "running" && Date.now() - started < 150_000) {
      const status = await run.getByRole("status").innerText();
      if (status !== last) log((last = status));
      await page.waitForTimeout(100);
      phase = await run.getAttribute("data-phase");
    }
    log(`${phase}, ${await run.locator("[data-state=done]").count()} steps`);
    for (const link of await run.locator("a[href*='/tx/']").all()) log(await link.getAttribute("href"));
    if (folder) await run.screenshot({ path: `${folder}/${name}-run.png` });
    await browser.close();
    return phase;
  }),
);
process.exitCode = results.every((phase) => phase === "done") ? 0 : 1;
