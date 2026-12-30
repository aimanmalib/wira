import { expect, test, type Page } from "@playwright/test";
import tokens from "../design/tokens.json" with { type: "json" };
import { en, expectLayout, recordWith, watch } from "./helpers";

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;
const LIGHT = rgb(tokens.color.page);
const DARK = rgb(tokens.dark.page);
const button = (page: Page) => page.getByRole("button", { name: en.nav.dark });
const expectPage = (page: Page, color: string) => expect(page.locator("body")).toHaveCSS("background-color", color);

/** Text whose contrast with the background behind it is under 4.5, with half-transparent backgrounds blended in. */
const faint = (page: Page) =>
  page.evaluate((floor) => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    // Paints the colours over each other, so that any notation of CSS can be read.
    const mix = (colors: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const light = (color: number[]) => {
      const [r, g, b] = color.map((part) => part / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const found: string[] = [];
    let read = 0;
    for (const element of document.querySelectorAll("body *")) {
      const text = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join("").trim();
      if (!text || !element.checkVisibility() || element.closest(".sr-only, script, style, option")) continue;
      const behind: string[] = [];
      for (let at: Element | null = element; at; at = at.parentElement) behind.unshift(getComputedStyle(at).backgroundColor);
      const [high, low] = [light(mix([...behind, getComputedStyle(element).color])), light(mix(behind))].sort((a, b) => b - a);
      const contrast = (high! + 0.05) / (low! + 0.05);
      read += 1;
      if (contrast < floor) found.push(`${contrast.toFixed(2)} "${text.slice(0, 40)}"`);
    }
    return { found: [...new Set(found)], enough: read > 20 };
  }, 4.5);

test("the page follows the device, and the button overrides it across pages until it is pressed again", async ({ page }) => {
  const log = watch(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expectPage(page, DARK);
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await button(page).click();
  await expectPage(page, LIGHT);
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
  await page.goto("/fix");
  await expectPage(page, LIGHT);
  await button(page).click();
  await expectPage(page, DARK);
  // The choice was dropped, so the page follows the device again.
  await page.emulateMedia({ colorScheme: "light" });
  await expectPage(page, LIGHT);
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
  log.expectClean();
});

test("a chosen theme is there before the script of the page has loaded", async ({ page }) => {
  await page.goto("/");
  await button(page).click();
  await expectPage(page, DARK);
  await page.route("**/_next/**/*.js", (route) => route.abort());
  await page.reload();
  await expectPage(page, DARK);
});

for (const scheme of ["light", "dark"] as const) {
  test(`all text can be read in ${scheme}, with every row open and a failed check`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.route("**/api/check?*", (route) => route.fulfill({ status: 502, json: { error: "unreachable" } }));
    for (const path of ["/", "/fix", "/api", `/token/${recordWith("rejects").contract}`]) {
      await page.goto(path);
      if (path === "/") {
        await page.getByRole("button", { name: en.check.again }).click();
        await expect(page.getByText(en.failure.unreachable)).toBeVisible();
      }
      await page.evaluate(() => document.querySelectorAll("details").forEach((details) => (details.open = true)));
      expect(await faint(page), path).toEqual({ found: [], enough: true });
    }
  });
}

test("the header fits at 320 and 768 px, dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");
    await expectLayout(page);
    // One line: the button is level with the name of the site.
    const [name, theme] = await Promise.all([page.locator("header > a").boundingBox(), button(page).boundingBox()]);
    expect(Math.abs(name!.y - theme!.y)).toBeLessThan(4);
    expect((await page.locator("header").boundingBox())!.height).toBeLessThan(70);
  }
});
