import { test, expect, type Page } from "@playwright/test";

// The classroom whiteboard, used as a teacher uses it. English labels.
test.use({ viewport: { width: 1440, height: 810 } });
const sign = async (page: Page, role: string) => {
  await page.goto("/login");
  await page.evaluate(() => localStorage.setItem("ala-lms-lang", "en"));
  await page.locator("[name=email]").fill(role + "@academy.test");
  await page.locator("[name=password]").fill(process.env["PREVIEW_" + role.toUpperCase()]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp("/lms/" + role + "$"), { timeout: 15000 });
};
// An empty page of its own for every test.
const open = async (page: Page) => {
  await sign(page, "teacher");
  await page.goto("/board");
  await expect(page.locator("svg.wb-page")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".wb")).toHaveAttribute("lang", "en");
  await page.waitForLoadState("networkidle");
  await button(page, "New board").click();
  await expect(strokes(page)).toHaveCount(0);
};
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const strokes = (page: Page) => page.locator("svg.wb-page .wb-stroke");
const line = async (page: Page, ...points: [number, number][]) => {
  await page.mouse.move(...points[0]);
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...p, { steps: 8 });
  await page.mouse.up();
};
const more = async (page: Page, name: string) => {
  await button(page, "More tools").click();
  await page.locator(".wb-more").getByRole("button", { name, exact: true }).click();
};

test("Whiteboard: write, rub out part of a line, undo, circle and move, and it is there on another device", async ({ page, browser }) => {
  test.setTimeout(60_000);
  await open(page);
  await line(page, [200, 200], [500, 200]);
  await button(page, "Red").click();
  await line(page, [200, 400], [500, 400]);
  await expect(strokes(page)).toHaveCount(2);
  // The eraser takes what it touches: the line is left in two parts.
  await button(page, "Eraser").click();
  await line(page, [350, 150], [350, 250]);
  await expect(strokes(page)).toHaveCount(3);
  await button(page, "Undo").click();
  await expect(strokes(page)).toHaveCount(2);
  // Circle the red line; it gets its frame, and moves, copies and locks.
  await button(page, "Select").click();
  await line(page, [150, 340], [560, 340], [560, 460], [150, 460], [150, 345]);
  await expect(page.locator(".wb-corner")).toHaveCount(4);
  const red = strokes(page).nth(1);
  const before = (await red.boundingBox())!;
  await line(page, [350, 400], [350, 520]);
  expect((await red.boundingBox())!.y - before.y).toBeGreaterThan(100);
  await button(page, "Copy").click();
  await expect(strokes(page)).toHaveCount(3);
  await button(page, "Lock").click();
  await expect(page.locator(".wb-corner")).toHaveCount(0);
  await expect(button(page, "Delete")).toBeDisabled();
  await button(page, "Unlock").click();
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/academy") && (r.request().postData() || "").includes("boardSave"));
  await button(page, "Delete").click();
  await expect(strokes(page)).toHaveCount(2);
  expect((await saved).status()).toBe(200);
  // Another device, same teacher: the same pages.
  const pages = await page.locator(".wb-count").innerText();
  const ctx = await browser.newContext({ storageState: { cookies: (await page.context().storageState()).cookies, origins: [] } });
  const other = await ctx.newPage();
  await other.goto(new URL("/board", page.url()).href);
  await expect(other.locator(".wb-count")).toHaveText("1/" + pages.split("/")[1], { timeout: 15000 });
  await other.locator(".wb-count").click();
  await other.locator(".wb-thumbs button").nth(+pages.split("/")[0] - 1).click();
  await expect(strokes(other)).toHaveCount(2);
  await ctx.close();
});

test("Whiteboard: two people write at once, each side of a split screen, and drawn shapes are set straight", async ({ page }) => {
  await open(page);
  const both = (x1: number, x2: number) =>
    page.evaluate(
      ([a, b]) => {
        const el = document.querySelector(".wb-stage")!;
        // Made-up fingers cannot be captured; real ones can.
        el.setPointerCapture = () => {};
        const send = (type: string, id: number, x: number, y: number) =>
          el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true, isPrimary: id === 11 }));
        send("pointerdown", 11, a, 200);
        send("pointerdown", 12, b, 200);
        for (let i = 1; i < 10; i++) {
          send("pointermove", 11, a + i * 9, 200 + i * 6);
          send("pointermove", 12, b + i * 9, 200 + i * 6);
        }
        send("pointerup", 11, a + 90, 260);
        send("pointerup", 12, b + 90, 260);
      },
      [x1, x2],
    );
  await both(200, 900);
  await expect(strokes(page)).toHaveCount(2);
  await button(page, "Menu").click();
  await button(page, "Split-Screen Writing").click();
  await page.getByRole("toolbar", { name: "Left side tools" }).getByRole("button", { name: "Green" }).click();
  await both(200, 900);
  await expect(strokes(page)).toHaveCount(4);
  await expect(page.locator('svg.wb-page .wb-stroke[fill="#2fa84f"]')).toHaveCount(1);
  await expect(page.locator('svg.wb-page .wb-stroke[fill="#d8343f"]')).toHaveCount(1);
  await button(page, "End split screen").click();
  // A rough box becomes a box.
  await button(page, "Menu").click();
  await page.getByRole("switch", { name: "Shape Recognition" }).click();
  await page.keyboard.press("Escape");
  await line(page, [500, 400], [800, 406], [802, 560], [498, 557], [502, 404]);
  await expect(strokes(page)).toHaveCount(4);
  await button(page, "Select").click();
  await page.mouse.click(501, 480);
  await expect(button(page, "Write text")).toBeVisible();
});

test("Whiteboard: tools, a picture, a PDF, the download, and the picture search", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  await more(page, "Table");
  await button(page, "3 rows × 4 columns").click();
  await expect(page.locator(".wb-corner")).toHaveCount(4);
  await more(page, "Note");
  await page.getByRole("textbox", { name: "Text" }).fill("الفاعل مرفوع");
  await page.mouse.click(1300, 600);
  await expect(page.locator("svg.wb-page")).toContainText("الفاعل مرفوع");
  for (const [name, title] of [["Stopwatch", "Stopwatch"], ["Countdown", "Countdown"], ["Calculator", "Calculator"]]) {
    await more(page, name);
    await expect(page.getByRole("dialog", { name: title })).toBeVisible();
    await page.getByRole("dialog", { name: title }).getByRole("button", { name: "Close" }).click();
  }
  // Pictures are found through the academy's server (answered here).
  const dot = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.route(/\/api\/board-images\?/, (r) =>
    new URL(r.request().url()).searchParams.get("src")
      ? r.fulfill({ contentType: "image/png", body: dot })
      : r.fulfill({ json: { pictures: [{ title: "Apple", src: "https://upload.wikimedia.org/x.png", w: 400, h: 300 }] } }),
  );
  await page.route("https://upload.wikimedia.org/**", (r) => r.fulfill({ contentType: "image/png", body: dot }));
  await more(page, "Browser");
  await page.locator(".wb-browser input").fill("apple");
  await page.keyboard.press("Enter");
  await page.locator(".wb-found button").first().click();
  await expect(page.locator("svg.wb-page image")).toHaveAttribute("href", /^\/api\/files\/[A-Za-z0-9_-]+$/, { timeout: 20000 });
  await page.locator(".wb-browser header button").click();
  await button(page, "Save").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download the page as a picture" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^board-\d+\.png$/);
  await page.keyboard.press("Escape");
  // Each page of a PDF is a new board to write on.
  const count = +(await page.locator(".wb-count").innerText()).split("/")[1];
  await page.locator(".wb > input[type=file]").setInputFiles("public/samples/ala-practice.pdf");
  await expect(page.locator(".wb-count")).toHaveText(`${count + 1}/${count + 1}`, { timeout: 30000 });
  await expect(page.locator("svg.wb-page image")).toHaveCount(1);
  // The mushaf is one tap away, and back.
  await button(page, "Menu").click();
  await button(page, "Mushaf").click();
  await expect(page.locator(".bd-madani, .bd-mushaf").first()).toBeVisible({ timeout: 20000 });
  await button(page, "Board").click();
  await expect(page.locator("svg.wb-page")).toBeVisible();
});

test("Whiteboard: on a phone every panel stays on the screen, and learners cannot search its pictures", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  for (const name of ["Menu", "Pen options", "More tools"]) {
    await button(page, name).click();
    const box = (await page.locator(".wb-panel").boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.keyboard.press("Escape");
  }
  expect((await page.request.get("/api/board-images?src=https://example.com/a.png")).status()).toBe(400);
  await page.context().clearCookies();
  await sign(page, "student");
  expect((await page.request.get("/api/board-images?q=apple")).status()).toBe(403);
});
