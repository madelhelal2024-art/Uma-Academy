import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const base = "http://127.0.0.1:" + (process.env.E2E_PORT || 3215);
const act = async (page: Page, p: any, expected = 200) => {
  const post = () => page.request.post("/api/academy", { headers: { Origin: base, "X-Academy": "1" }, data: p });
  let r = await post();
  // An open page may save at the same moment; the server asks to try again.
  for (let i = 0; i < 3 && r.status() === 409 && expected !== 409; i++) r = await post();
  const d = await r.json();
  expect(r.status(), JSON.stringify(d.error)).toBe(expected);
  return d;
};
const sign = async (page: Page, email: string, password: string) => {
  await page.goto("/login");
  await page.evaluate(() => localStorage.setItem("ala-lms-lang", "en"));
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(password);
  const enter = () => page.getByRole("button", { name: "Sign in", exact: true }).click();
  await enter();
  // The per-account limit (10 sign-ins a minute) is real: wait it out once.
  const limited = page.getByRole("alert").filter({ hasText: "Too many" });
  await expect(limited.or(page.locator("aside nav")).first()).toBeVisible({ timeout: 10000 });
  if (await limited.isVisible()) {
    test.info().setTimeout(test.info().timeout + 75000);
    await page.waitForTimeout(61000);
    await enter();
  }
  await expect(page).toHaveURL(/\/lms\//);
  await page.waitForLoadState("networkidle");
};
const staff = (page: Page, role: string) => sign(page, role + "@academy.test", process.env["PREVIEW_" + role.toUpperCase()]!);
const open = async (page: Page, role: string, name: string) => {
  await page.goto("about:blank");
  await page.goto("/lms/" + role + "#" + encodeURIComponent(name));
};

test("Learner's movements: read along, a correction, the exam's ring and points", async ({ browser }) => {
  test.setTimeout(90_000);
  const tab = async (more = {}) => (await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 }, ...more })).newPage();
  const [admin, learner] = [await tab(), await tab()];
  await staff(admin, "admin");
  await act(admin, { action: "account", name: "Moving learner", email: "moving-learner@example.test", password: "Moving-learner-2026", role: "student" });
  await act(admin, {
    action: "buildCourse", title: "Moving course", program: "Arabic Language", mode: "Self-paced", status: "Published",
    units: [{ title: "Unit", lessons: [
      { title: "A story to read", mode: "Article", status: "Published", rich: "<p>ذهبت <strong>لين</strong> إلى المكتبة وقرأت ﴿آية﴾ قصة جميلة</p><p><del>هذا مدرسة</del> <ins>هذه مدرسة</ins></p>" },
      { title: "The exam lesson", mode: "Quiz", status: "Published", body: "x" },
    ] }],
  });
  const d = await (await admin.request.get("/api/academy")).json();
  const course = d.rows.find((r: any) => r.kind === "course" && r.title === "Moving course").id;
  await act(admin, { action: "create", kind: "enrollment", course, student: d.users.find((u: any) => u.name === "Moving learner").id });
  await act(admin, {
    action: "create", kind: "quiz", course, lesson: d.rows.find((r: any) => r.kind === "lesson" && r.title === "The exam lesson").id,
    title: "Moving exam", body: "Answer", pass: 50, maxAttempts: 2, questions: [{ type: "single", prompt: "Hello?", options: ["مرحبا", "شكرا"], correct: 0 }],
  });

  await sign(learner, "moving-learner@example.test", "Moving-learner-2026");
  await open(learner, "student", "Courses");
  await learner.locator(".learn-card", { hasText: "Moving course" }).getByRole("button", { name: "Start the course" }).click();
  // The marked word moves on, and the text itself is untouched.
  const marked = () => learner.evaluate(() => [...((CSS as any).highlights.get("read-along") || [])].map(String).join());
  await learner.getByLabel("Speed").selectOption("Fast");
  await learner.getByRole("button", { name: "Read with me" }).click();
  await expect.poll(marked, { intervals: [60] }).toBe("لين");
  const seen = new Set<string>();
  await expect.poll(async () => { seen.add(await marked()); return seen.has("جميلة"); }, { intervals: [60], timeout: 9000 }).toBe(true);
  expect([...seen].some((w) => w.includes("آية") || w.includes("مدرسة"))).toBe(false);
  await expect(learner.getByRole("button", { name: "Read with me" })).toBeVisible();
  await expect(learner.locator(".lesson-read strong")).toHaveText("لين");
  // The correction ends with both sentences readable, and plays again.
  const fix = learner.locator(".rich-view p", { has: learner.locator("ins") });
  await expect(fix).toHaveClass(/correcting/);
  await learner.getByRole("button", { name: "Show the correction again" }).click();
  await expect(fix.locator("ins")).toHaveText("هذه مدرسة");

  // Ten points for the lesson, and twenty for a full mark.
  const chip = learner.locator(".points-chip .sr-only");
  await expect(chip).toHaveText("0");
  await learner.getByRole("button", { name: "Mark complete and continue" }).click();
  await expect(chip).toHaveText("10");
  await learner.locator(".task-card").getByRole("button", { name: "Start the exam" }).click();
  await learner.getByRole("button", { name: "Start the exam now" }).click();
  await learner.locator(".exam-q:visible").getByText("مرحبا").click();
  await learner.getByRole("button", { name: "Hand in the exam" }).click();
  await expect(learner.locator(".exam-score")).toHaveText("100%");
  await expect(learner.locator(".exam-verdict")).toHaveText("Passed");
  await expect(learner.locator(".exam-result .points-chip .sr-only")).toHaveText("30");
  // The celebration never hides the result under it.
  await expect(learner.locator("body > canvas")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(learner.locator("body > canvas")).toHaveCount(0, { timeout: 9000 });

  // The teacher's editor writes a correction from two sentences.
  await admin.goto("/lms/admin#Announcements");
  await admin.getByRole("button", { name: "New announcement" }).click();
  const answers = ["كتاب جديدة", "كتاب جديد"];
  admin.on("dialog", (q) => void q.accept(answers.shift()));
  await admin.locator(".rich-area").first().click();
  await admin.getByRole("button", { name: "Mistake and correction" }).click();
  await expect(admin.locator(".rich-area del")).toHaveText("كتاب جديدة");
  await expect(admin.locator(".rich-area ins")).toHaveText("كتاب جديد");
});

test("Website's movements: an article read along, its correction, plan prices and a sent request", async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await (await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } })).newPage();
  await staff(page, "admin");
  const part = (key: string, type: string, ar: string[]) => ({ key, type, en: ["", ""], ar, style: {}, images: [], links: [], alts: [] });
  await act(page, {
    action: "publication", base: "",
    page: {
      slug: "moving-post", post: true, byline: "UMA Academy", category: "Arabic Language", arCategory: "اللغة العربية", title: "مقال متحرك", arTitle: "مقال متحرك",
      description: "", arDescription: "وصف", canonical: "", share: "", noindex: false, nofollow: false, sitemap: true,
      blocks: [part("r0", "rich", ["", "<p>قرأت لين قصة ﴿آية﴾ جميلة جدا</p><blockquote>اقتباس</blockquote><p><del>هذا مدرسة</del> <ins>هذه مدرسة</ins></p>"])],
      menu: [{ en: "Home", ar: "الرئيسية", href: "/" }], rates: [12, 11, 10],
    },
  });
  await page.goto("/ar/moving-post");
  const marked = () => page.evaluate(() => [...((CSS as any).highlights.get("read-along") || [])].map(String).join());
  await page.getByLabel("السرعة").selectOption("0.6");
  await page.getByRole("button", { name: "اقرأ معي" }).click();
  const seen = new Set<string>();
  await expect.poll(async () => { seen.add(await marked()); return seen.has("جدا"); }, { intervals: [60], timeout: 9000 }).toBe(true);
  expect([...seen].filter((w) => /آية|اقتباس|مدرسة/.test(w))).toEqual([]);
  await expect(page.getByRole("button", { name: "اقرأ معي" })).toBeVisible();
  await expect(page.locator("main p", { has: page.locator("ins") })).toHaveClass(/correcting/);
  await page.getByRole("button", { name: "أعد عرض التصحيح" }).click();

  // The academy's own page has no price list; one built in the studio still sells plans.
  const plansSection = JSON.parse(readFileSync("lib/v18.json", "utf8")).templates["pricing-3"].texts;
  await act(page, {
    action: "publication", base: "",
    page: {
      slug: "rolling-plans", post: false, title: "Monthly plans", arTitle: "الخطط الشهرية", description: "", arDescription: "", canonical: "", share: "",
      noindex: false, nofollow: false, sitemap: true, menu: [{ en: "Home", ar: "الرئيسية", href: "/" }], rates: [12, 11, 10],
      blocks: [{ key: "plans", type: "pricing-3", en: plansSection, ar: plansSection, style: {}, images: [], links: [], alts: [] }],
    },
  });
  await page.goto("/ar/rolling-plans");
  const plan = page.locator("[data-plans] .plan").nth(1);
  await plan.locator("select").selectOption("10");
  await expect(plan.locator(".rolling")).toHaveCSS("direction", "ltr");
  await expect(plan.locator(".price span")).toHaveText("$110.00");
  await expect(plan.locator(".rolling")).toHaveCount(0);

  // The tick is drawn only when the request was accepted.
  let ok = false;
  await page.route("**/api/academy", (r) => r.fulfill({ status: ok ? 200 : 400, json: ok ? { ok } : { error: "Check the phone number" } }));
  await page.goto("/contact");
  const form = page.locator("form[data-request]");
  const send = () => form.evaluate((f: HTMLFormElement) => f.dispatchEvent(new Event("submit", { cancelable: true })));
  await send();
  await expect(form.getByRole("status")).toHaveText("Check the phone number");
  await expect(form.locator(".sent-tick")).toHaveCount(0);
  ok = true;
  await send();
  await expect(form.locator(".sent-tick")).toHaveCount(1);
});
