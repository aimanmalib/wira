import { expect, test, type Page } from "@playwright/test";
import site from "../site.config.json" with { type: "json" };
import { en, expectLayout } from "./helpers";

const { id, seconds, player } = site.film;
const own = (url: string) => new URL(url).hostname === "127.0.0.1";

test("the film asks nothing of another site until it is pressed, then the player opens with the focus", async ({ page }) => {
  const elsewhere: string[] = [];
  page.on("request", (request) => own(request.url()) || elsewhere.push(request.url()));
  await page.route((url) => !own(url.href), (route) => route.fulfill({ contentType: "text/html", body: "<title>player</title>" }));
  await page.goto("/");
  await page.getByRole("link", { name: en.film.link.replace("{seconds}", String(seconds)) }).click();
  const play = page.getByRole("button", { name: en.film.play.replace("{seconds}", String(seconds)) });
  await expect(play).toBeInViewport();
  await expectLayout(page);
  expect(elsewhere).toEqual([]);

  await play.click();
  const frame = page.locator("#film iframe");
  await expect(frame).toBeFocused();
  await expect(frame).toHaveAttribute("src", new RegExp(`/${id}\\?.*autoplay=1`));
  await expect.poll(() => elsewhere.length).toBeGreaterThan(0);
  expect(elsewhere.every((url) => url.startsWith(player))).toBe(true);
  await expectLayout(page);
});

const second = (page: Page) => page.locator("#film video").evaluate((video: HTMLVideoElement) => video.currentTime);

test("the preview plays when it comes into view, and not before", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(500);
  expect(await second(page)).toBe(0);
  await page.locator("#film video").scrollIntoViewIfNeeded();
  await expect.poll(() => second(page)).toBeGreaterThan(0.5);
});

test("the preview stays still for a visitor who asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("#film video").scrollIntoViewIfNeeded();
  await expect(page.locator("#film video")).toBeInViewport();
  await page.waitForTimeout(1500);
  expect(await second(page)).toBe(0);
});

test("the files of the preview are served", async ({ request }) => {
  for (const [type, mime] of [["webm", "video/webm"], ["mp4", "video/mp4"], ["webp", "image/webp"]]) {
    const answer = await request.get(`/film/${id}.${type}`);
    expect(answer.status()).toBe(200);
    expect(answer.headers()["content-type"]).toContain(mime);
  }
});
