import { test, expect, type Page } from "@playwright/test";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
async function login(p: Page, role = "teacher") {
  await p.goto("/");
  await p.locator(".game").first().waitFor();
  await btn(p, "Sign in").click();
  await p.locator("[name=email]").fill(role + "@studio.test");
  await p.locator("[name=password]").fill(process.env.GS_TEST!);
  await p.locator("form .primary").click();
  await btn(p, "Sign out").waitFor();
}
async function open(p: Page) {
  await p.locator(".open").filter({ hasText: "Everyday Arabic" }).click();
}
const width = async (p: Page) =>
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(2);
test("Guest library, keyboard, Arabic mobile, dark mode and quiz", async ({
  page: p,
}) => {
  await p.goto("/");
  await expect(p.locator(".game")).toHaveCount(4);
  await p.screenshot({ path: "../front.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  await btn(p, "عربي").click();
  await expect(p.locator("html")).toHaveAttribute("dir", "rtl");
  await width(p);
  await p.screenshot({ path: "../mobile.png" });
  await btn(p, "Theme").click();
  await btn(p, "EN").click();
  await open(p);
  await width(p);
  await btn(p, "Play now").press("Enter");
  for (let n = 0; n < 5; n++) {
    await p.locator(".options button").first().click();
    if (n < 4) await btn(p, "Next").click();
  }
  await expect(p.locator(".cup")).toBeVisible();
});
test("Teacher edits, imports CSV, uploads, saves bank, restores and assigns", async ({
  page: p,
  browser,
}) => {
  await login(p);
  await btn(p, "Create game").click();
  await p.getByLabel("Game title").fill("Vocabulary test");
  await p
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "items.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("prompt,answer,group\nMoon,قَمَر,night\nSun,شَمْس,day"),
    });
  await expect(p.getByLabel("Prompt").first()).toHaveValue("Moon");
  await p.locator("input[type=file]").first().setInputFiles("public/logo.png");
  await p.locator(".fields select").first().selectOption({ label: "logo.png" });
  await btn(p, "Save set to bank").click();
  await expect(p.locator("aside")).toContainText("Added to bank");
  await btn(p, "Save game").click();
  await p.locator(".detail").waitFor();
  await btn(p, "Edit").click();
  await p.getByLabel("Game title").fill("New vocabulary");
  await btn(p, "Save game").click();
  await btn(p, "Edit").click();
  await p.getByLabel("Restore").selectOption("1");
  await expect(p.getByLabel("Game title")).toHaveValue("Vocabulary test");
  await btn(p, "Save game").click();
  await btn(p, "Classes").click();
  await p.getByPlaceholder("Class name").fill("Arabic group");
  await p.locator("input[type=checkbox]").first().check();
  await btn(p, "Create class").click();
  await expect(p.locator("main")).toContainText("Arabic group");
  await btn(p, "Library").click();
  await p.locator(".open").filter({ hasText: "Vocabulary test" }).click();
  await p
    .getByLabel("Class", { exact: true })
    .selectOption({ label: "Arabic group" });
  await btn(p, "Assign").click();
  await btn(p, "Close task").waitFor();
  const st = await browser.newPage();
  await login(st, "student");
  await btn(st, "Classes").click();
  await btn(st, "Play").click();
  await expect(st.locator(".options")).toBeVisible();
  await st.close();
});
test("Two independent players, host control, reload and scoreboard", async ({
  page: p,
  browser,
}) => {
  await login(p);
  await open(p);
  await btn(p, "Team quiz").click();
  await btn(p, "Host room").click();
  const pin = await p.locator(".pin").innerText();
  const learners = await Promise.all(
    ["Owl", "Fox"].map(async (name) => {
      const x = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      await x.goto("/?pin=" + pin);
      await x.locator("[name=nickname]").fill(name);
      await btn(x, "Join").click();
      await x.locator(".pin").waitFor();
      return x;
    }),
  );
  await expect(p.locator(".room")).toContainText("Fox");
  await btn(p, "Start game").click();
  await learners[0].reload();
  for (const x of learners) {
    await x.locator(".options button").first().click();
    await expect(x.locator("main")).toContainText("Answer recorded");
    await width(x);
  }
  await btn(p, "Pause").click();
  await btn(p, "Continue").click();
  await btn(p, "End now").click();
  for (const x of learners) {
    await expect(x.locator("main")).toContainText("Final results");
    await x.close();
  }
  await btn(p, "Play again").click();
  await p.locator(".pin").waitFor();
});
test("Academy and platform roles manage settings, accounts, mock invoices", async ({
  page: p,
}) => {
  await login(p, "admin");
  await btn(p, "People").click();
  await p.locator("[name=name]").fill("Review");
  await p.locator("[name=email]").fill("review@example.test");
  await p.locator("[name=password]").fill(process.env.GS_TEST!);
  await btn(p, "Create account").click();
  await expect(p.locator("main")).toContainText("review@example.test");
  await btn(p, "Settings").click();
  await btn(p, "Simulate invoice").click();
  await expect(p.locator("main")).toContainText("Simulated");
  await btn(p, "Sign out").click();
  await p.locator(".game").first().waitFor();
  await login(p, "super");
  await btn(p, "Settings").click();
  await p.getByPlaceholder("New organization").fill("Another tenant");
  await btn(p, "Create").click();
  await expect(p.locator("main")).toContainText("Another tenant");
});
for (const mode of [
  "Balloon pop",
  "Drag and drop",
  "Match up",
  "Memory",
  "Spin the wheel",
  "Open the box",
  "Flashcards",
  "True or false",
  "Group sort",
  "Crossword",
  "Word search",
  "Anagram",
  "Missing letter",
  "Car race",
  "Random cards",
]) {
  test(mode + " • interact", async ({ page: p }) => {
    await p.goto("/");
    await open(p);
    await btn(p, mode).click();
    await btn(p, "Play now").click();
    await p.locator(".play").waitFor();
    if (mode === "Car race") {
      await p.locator("canvas").waitFor();
      await p.waitForTimeout(500);
      await p.screenshot({ path: "../race.png" });
    }
    if (mode === "Memory" || mode === "Match up") {
      await p.locator(".pairs button").first().click();
      await p.locator(".pairs>div").nth(1).locator("button").first().click();
    } else if (mode === "Balloon pop") {
      const target = p.locator(".options button").first();
      await target.waitFor();
      const box = await target.boundingBox();
      expect(box).toBeTruthy();
      await p.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    } else if (mode === "Drag and drop") {
      await p.locator(".options button").first().dragTo(p.locator(".target"));
    } else if (mode === "Crossword") {
      await p.locator(".gridboard button").first().click();
      await p.getByLabel("Answer").fill("كتاب");
      await btn(p, "Check").click();
    } else if (mode === "Word search") {
      await p.locator(".gridboard button").nth(0).click();
      await p.locator(".gridboard button").nth(1).click();
    } else if (mode === "Anagram") {
      await p.locator(".tile").first().waitFor();
      for (const b of await p.locator(".tile").all()) await b.click();
      await btn(p, "Check").click();
    } else {
      if (mode === "Spin the wheel") await btn(p, "Spin").click();
      if (mode === "Open the box") await p.locator(".box").first().click();
      if (mode.includes("cards")) await p.locator(".cardface").click();
      await p.locator(".options button").first().click();
    }
    await expect(btn(p, "Next")).toBeVisible();
  });
}
test("Arabic on a live Phaser canvas, sentence activity and signed embed", async ({
  page: p,
}) => {
  await login(p);
  await open(p);
  await p.locator("summary").filter({ hasText: "Embed in a book" }).click();
  await btn(p, "Create 24h embed").click();
  await expect(p.locator("textarea")).toHaveValue(/iframe/);
  const link = await p.locator("textarea").inputValue();
  await p.goto(link.split('src="')[1].split('"')[0]);
  await expect(p.locator("header")).toHaveCount(0);
  await btn(p, "Car race").click();
  await btn(p, "Play now").click();
  await p.locator(".track canvas").waitFor();
  await p.waitForTimeout(650);
  await p.screenshot({ path: "../arabic-canvas.png" });
  await p.goto("/");
  await p.locator(".open").filter({ hasText: "Speaking" }).click();
  await btn(p, "Sentence builder").click();
  await btn(p, "Play now").click();
  await p.locator(".tile").first().waitFor();
  for (const b of await p.locator(".tile").all()) await b.click();
  await btn(p, "Check").click();
  await btn(p, "Next").waitFor();
});
for (const mode of ["Missing word", "Complete the sentence"])
  test(mode + " • sentences", async ({ page: p }) => {
    await p.goto("/");
    await p.locator(".open").filter({ hasText: "Speaking" }).click();
    await btn(p, mode).click();
    await btn(p, "Play now").click();
    if (mode === "Missing word")
      await p.locator(".options button").first().click();
    else {
      await p.getByLabel("Answer").fill("اللغة");
      await btn(p, "Check").click();
    }
    await btn(p, "Next").waitFor();
  });
for (const mode of ["Team race", "Live quiz", "Word battle", "Fastest answer"])
  test(mode + " • hosted flow", async ({ page: p, browser }) => {
    await login(p);
    await open(p);
    await btn(p, mode).click();
    await btn(p, "Host room").click();
    const pin = await p.locator(".pin").innerText(),
      x = await browser.newPage();
    await x.goto("/?pin=" + pin);
    await x.locator("[name=nickname]").fill("Bird");
    await btn(x, "Join").click();
    await btn(p, "Start game").click();
    if (mode === "Word battle") {
      await x.getByLabel("Word").fill("كتاب");
      await btn(x, "Submit").click();
    } else await x.locator(".options button").first().click();
    await expect(x.locator("main")).toContainText("Answer recorded");
    await btn(p, "End now").click();
    await expect(x.locator("main")).toContainText("Final results");
    await x.close();
  });
for (const mode of ["Image matching", "Dictation", "Listen & choose"]) {
  test(mode + " • media interaction", async ({ page: p }) => {
    await login(p);
    await btn(p, "Create game").click();
    await p.getByLabel("Game title").fill(mode + " demo");
    const image = mode === "Image matching";
    const upload = p.locator("input[type=file]").first();
    if (image) await upload.setInputFiles("public/logo.png");
    else {
      const { execFileSync } = await import("node:child_process");
      const buffer = execFileSync("ffmpeg", [
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=330:duration=0.4",
        "-f",
        "mp3",
        "pipe:1",
      ]);
      await upload.setInputFiles({
        name: "tone.mp3",
        mimeType: "audio/mpeg",
        buffer,
      });
    }
    for (let i = 0; i < 2; i++) {
      await p
        .getByLabel("Prompt", { exact: true })
        .nth(i)
        .fill("Prompt " + i);
      await p
        .getByLabel("Correct answer", { exact: true })
        .nth(i)
        .fill(i ? "بيت" : "باب");
      await p
        .locator(".fields select")
        .nth(i)
        .selectOption({ label: image ? "logo.png" : "tone.mp3" });
    }
    await btn(p, "Save game").click();
    await btn(p, mode).click();
    await btn(p, "Play now").click();
    await p.locator(".play .asset").waitFor();
    if (mode === "Dictation") {
      await p.getByLabel("Answer").fill("بيت");
      await btn(p, "Check").click();
    } else await p.locator(".options button").first().click();
    await btn(p, "Next").waitFor();
  });
}
