import { test, expect, type Page } from "@playwright/test";
const base = "http://127.0.0.1:" + (process.env.E2E_PORT || 3215);
const act = async (page: Page, p: any) => {
  const post = () => page.request.post("/api/academy", { headers: { Origin: base, "X-Academy": "1" }, data: p });
  let r = await post();
  // Another test may save at the same moment; the server asks to try again.
  for (let i = 0; i < 3 && r.status() === 409; i++) r = await post();
  const d = await r.json();
  expect(r.status(), JSON.stringify(d.error)).toBe(200);
  return d;
};

test("Class reports, monthly results with their certificate, the teachers' follow-up and a timetable change", async ({ browser }) => {
  test.setTimeout(180_000);
  const open = async (email: string, password: string) => {
    const page = await (await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } })).newPage();
    await page.goto("/login");
    await page.evaluate(() => localStorage.setItem("ala-lms-lang", "en"));
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/lms\//, { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    return page;
  };
  const show = async (page: Page, name: string) => {
    await page.goto(new URL(page.url()).pathname + "#" + encodeURIComponent(name));
    await page.reload();
    await expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
  };
  const admin = await open("admin@academy.test", process.env.PREVIEW_ADMIN!);
  const people = { teacher: "res-teacher", learner: "res-learner", second: "res-second", head: "res-head" } as const;
  for (const [role, name] of Object.entries(people)) await act(admin, { action: "account", name, email: name + "@example.test", password: name + "-2026-pass", role: ["learner", "second"].includes(role) ? "student" : role });
  let d = await act(admin, { action: "saveRoom", title: "71", capacity: 9 });
  d = await act(admin, { action: "saveRoom", title: "72", capacity: 9 });
  const id = (n: string) => d.users.find((u: any) => u.name === n).id;
  const room = (n: string) => d.rows.find((r: any) => r.kind === "room" && r.title === n).id;
  await act(admin, { action: "saveDepartment", title: "Global", ref: id("res-head"), items: ["Global Children"] });
  const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
  await act(admin, { action: "planGroup", teacher: id("res-teacher"), title: "Results group", program: "Global Children", students: [id("res-learner"), id("res-second")], slots: [{ start: at(-2), end: at(-1) }, { start: at(7 * 1440), end: at(7 * 1440 + 50) }], name: "Results class", room: room("71") });

  const teacher = await open("res-teacher@example.test", "res-teacher-2026-pass");
  await show(teacher, "Learner follow-up");
  await teacher.getByRole("button", { name: "Write a class report" }).click();
  await teacher.locator("label", { hasText: "Group" }).locator("select").selectOption({ label: "Results group" });
  await teacher.locator("label", { hasText: "Learner" }).locator("select").first().selectOption({ label: "res-learner" });
  await teacher.getByLabel("Lesson or skill").fill("At the market");
  await teacher.getByRole("spinbutton", { name: "Reading" }).fill("90");
  await teacher.getByRole("spinbutton", { name: "Writing" }).fill("80");
  await expect(teacher.getByText("Average: 85/100 · Very good")).toBeVisible();
  await teacher.getByRole("button", { name: "Save, then the next learner" }).click();
  await expect(teacher.getByRole("cell", { name: /85\/100/ })).toBeVisible();
  // The lesson stays for the next learner; the marks do not.
  await expect(teacher.getByLabel("Lesson or skill")).toHaveValue("At the market");
  await expect(teacher.getByRole("spinbutton", { name: "Reading" })).toHaveValue("");

  await show(teacher, "Results and certificates");
  await teacher.locator("label", { hasText: "Group" }).locator("select").first().selectOption({ label: "Results group" });
  await teacher.getByLabel("One level for the whole group").selectOption("Level 2");
  await teacher.getByLabel("Mark out of 100 · res-learner").fill("88");
  await teacher.getByLabel("Mark out of 100 · res-second").fill("40");
  await teacher.getByRole("button", { name: "Save the marks" }).click();
  await expect(teacher.getByText("Waiting for approval", { exact: true }).nth(1)).toBeVisible();
  await expect(teacher.getByRole("button", { name: /Approve and issue/ })).toHaveCount(0);

  const head = await open("res-head@example.test", "res-head-2026-pass");
  await show(head, "Teachers' follow-up");
  const line = head.getByRole("row", { name: /Results group/ });
  await expect(line).toContainText("1 / 2");
  await line.getByRole("button", { name: /Remind the teacher/ }).click();
  await expect.poll(async () => (await (await teacher.request.get("/api/academy")).json()).rows.some((r: any) => r.kind === "notice" && r.title.startsWith("Reports missing"))).toBe(true);
  await show(head, "Results and certificates");
  await head.getByRole("button", { name: "Select all waiting" }).click();
  await head.getByRole("button", { name: "Approve and issue (2)" }).click();
  await expect(head.getByText(/^UMA-\d{8}-[0-9A-F]{12}$/)).toHaveCount(1);
  const [file] = await Promise.all([head.waitForEvent("download"), head.getByRole("button", { name: "Certificate PDF · res-learner" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^UMA-.*\.pdf$/);

  // Another classroom for next week's class.
  await show(head, "Timetable");
  await head.getByRole("textbox", { name: "Day" }).or(head.locator("input[type=date]")).first().fill(new Date(Date.now() + 7 * 864e5).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }));
  await head.getByRole("button", { name: /Results group/ }).click();
  await head.locator("form label", { hasText: "Classroom" }).locator("select").selectOption({ label: "72" });
  await head.getByRole("button", { name: "Save the change" }).click();
  await expect(head.getByRole("row", { name: /^72/ })).toContainText("Results group");

  const learner = await open("res-learner@example.test", "res-learner-2026-pass");
  await show(learner, "My results");
  await expect(learner.getByRole("row", { name: /Global Children/ })).toContainText("88/100");
  await expect(learner.getByRole("button", { name: /Certificate PDF/ })).toBeVisible();
  const own = await (await learner.request.get("/api/academy")).json();
  expect(own.rows.filter((r: any) => r.kind === "result")).toHaveLength(1);
  expect(own.rows.some((r: any) => r.title?.startsWith("Class change"))).toBe(true);
});
