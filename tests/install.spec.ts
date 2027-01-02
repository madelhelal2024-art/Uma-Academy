import { test, expect, type Page } from "@playwright/test";

// Chrome decides itself when to offer installing, so the tests send its event.
const offer = (page: Page) =>
  page.evaluate(() => {
    const e: any = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = async () => ((window as any).asked = true);
    dispatchEvent(e);
  });

test.describe("Installing the app on a phone", () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });

  test("the panel opens, installs, and rests after Not now", async ({ page }) => {
    await page.goto("/ar");
    await offer(page);
    const box = page.locator("dialog.uma-install");
    await expect(box).toBeVisible();
    await expect(box.getByRole("heading")).toHaveText("أكاديمية أمة بين تطبيقاتك");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await box.getByRole("button", { name: "تثبيت" }).click();
    await expect.poll(() => page.evaluate(() => (window as any).asked)).toBe(true);
    await expect(box).toHaveCount(0);

    await page.evaluate(() => localStorage.removeItem("ala-install"));
    await page.goto("/");
    await offer(page);
    await expect(box.getByRole("heading")).toHaveText("UMA among your apps");
    await box.getByRole("button", { name: "Not now" }).click();
    await page.reload();
    await offer(page);
    await page.waitForTimeout(4000);
    await expect(box).toHaveCount(0);
  });

  test("the platform offers the same app, and waits while someone types", async ({ page }) => {
    await page.goto("/");
    await page.goto("/login");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
    await page.locator("input").first().focus();
    await offer(page);
    await page.waitForTimeout(4000);
    await expect(page.locator("dialog.uma-install")).toHaveCount(0);
    await page.locator("input").first().blur();
    await expect(page.locator("dialog.uma-install")).toBeVisible();
  });
});

test.describe("An iPhone", () => {
  test.use({
    viewport: { width: 390, height: 800 },
    hasTouch: true,
    isMobile: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  test("shows the two steps", async ({ page }) => {
    await page.goto("/ar");
    await expect(page.locator("dialog.uma-install li")).toHaveCount(2);
  });
});

test("A computer shows no panel", async ({ page }) => {
  await page.goto("/");
  await offer(page);
  await page.waitForTimeout(4000);
  await expect(page.locator("dialog.uma-install")).toHaveCount(0);
});
