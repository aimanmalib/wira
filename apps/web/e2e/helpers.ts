import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { isMeasurementFile, summarizeBuilds, type Atlas, type CustomTags, type ExchangePayments, type Mentions, type Routes, type SavedMeasurement, type TokenRecord, type Verdict } from "@wira/core";

const repository = join(import.meta.dirname, "..", "..", "..");
const read = (file: string): unknown => JSON.parse(readFileSync(join(repository, file), "utf8"));

export const en = read("apps/web/messages/en.json") as typeof import("../messages/en.json");
export const atlas = read("atlas/mainnet.json") as Atlas;
export const routes = read("atlas/routes.json") as Routes;
export const { builds } = summarizeBuilds(atlas, 1);
export const customTags = read("atlas/custom-tags.json") as CustomTags;
export const exchanges = read("atlas/exchanges.json") as ExchangePayments;
export const mentions = read("atlas/github-mentions.json") as Mentions;

const recorded = readdirSync(join(repository, "fixtures"))
  .filter(isMeasurementFile)
  .map((name) => (read(`fixtures/${name}`) as SavedMeasurement).record);

/** A recorded measurement with this verdict, to answer the page with. */
export function recordWith(verdict: Verdict): TokenRecord {
  const record = recorded.find(({ verdict: { w, m }, kind }) => kind === "custom" && w === verdict && m === verdict);
  if (!record) throw new Error(`No fixture has the verdict ${verdict}`);
  return record;
}

/** Collects console errors, page errors and failed requests. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(`console: ${message.text()}`));
  page.on("pageerror", (error) => problems.push(`page: ${error.message}`));
  // A browser may drop the preview of the film before its end. That it is served is a test of its own.
  page.on("requestfailed", (request) => !request.url().includes("/film/") && problems.push(`request: ${request.url()}`));
  return { expectClean: () => expect(problems).toEqual([]) };
}

/** Uses the menu as it is at this width: a row of links, or a button that opens them. */
export async function followMenu(page: Page, name: string) {
  const button = page.locator("header summary");
  if (await button.isVisible()) await button.click();
  await page.getByRole("banner").getByRole("link", { name, exact: true }).click();
}

/** Opens each folded part that holds `inside`, the outer one first. Does nothing where this width shows it already. */
export async function unfold(page: Page, inside: string) {
  const buttons = page.locator(inside).first().locator("xpath=ancestor::*[@data-fold]/*[self::h2 or self::h3]/button");
  for (const button of await buttons.all()) if (await button.isVisible()) await pressOpen(button, "click");
}

/** The first press can come before the script of the page is ready. */
export async function pressOpen(button: Locator, how: "click" | "Enter") {
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) === "false") await (how === "click" ? button.click() : button.press(how));
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
}

/** Opens every row, every folded part, and the whole list of tokens. */
export async function openEverything(page: Page) {
  const closed = page.locator("[data-fold=closed] > :is(h2, h3) > button:visible");
  await expect(async () => {
    while ((await closed.count()) > 0) await closed.first().click({ timeout: 1000 });
  }).toPass();
  const more = page.locator("[data-view=token] button:visible").filter({ hasText: /^Show all/ });
  if ((await more.count()) > 0) await more.click();
  await page.evaluate(() => document.querySelectorAll("details").forEach((details) => (details.open = true)));
}

const TOUCH = 44;

/** Nothing is wider than the screen, and everything that can be tapped is large enough. */
export async function expectLayout(page: Page) {
  const found = await page.evaluate((touch) => {
    const { clientWidth, scrollWidth } = document.documentElement;
    const visible = [...document.querySelectorAll("body *")].filter((element) => element.checkVisibility() && !element.closest(".sr-only"));
    const name = (element: Element) => `${element.tagName} "${element.textContent?.trim().slice(0, 40)}"`;
    const wide = visible.filter((element) => element.getBoundingClientRect().right > clientWidth + 0.5).map(name);
    const small = visible
      .filter((element) => element.matches("a, button, input, select, summary"))
      // Links inside a sentence or a value follow the text size.
      .filter((element) => !(element.matches("a") && getComputedStyle(element).display === "inline"))
      .filter((element) => {
        // The label of a checkbox is what gets tapped.
        const target = element.matches("[type=checkbox]") ? (element.closest("label") ?? element) : element;
        const { width, height } = target.getBoundingClientRect();
        return width < touch - 0.5 || height < touch - 0.5;
      })
      .map(name);
    return { overflow: scrollWidth - clientWidth, wide, small };
  }, TOUCH);
  expect(found).toEqual({ overflow: 0, wide: [], small: [] });
}

/** Answers the POST of a testnet demo from the page itself: each `send` is one line, `end` closes the answer. */
export async function stubRun(page: Page, endpoint: "/api/demo/router" | `/api/demo/deposit?id=${bigint}`) {
  await page.addInitScript((endpoint) => {
    const real = window.fetch;
    window.fetch = async (input, init) => {
      if (input !== endpoint) return real(input, init);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          Object.assign(window, {
            runSend: (line: unknown) => controller.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`)),
            runEnd: () => controller.close(),
          });
        },
      });
      return new Response(body, { status: 200 });
    };
  }, endpoint);
  return {
    send: (line: object) => page.evaluate((value) => (window as unknown as { runSend(line: unknown): void }).runSend(value), line),
    end: () => page.evaluate(() => (window as unknown as { runEnd(): void }).runEnd()),
  };
}

export const deployment = read("deployments/testnet.json") as typeof import("../../../deployments/testnet.json");
