import { test, expect, type Page } from "@playwright/test";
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
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/lms\//);
  // Its scripts have started: a changed address now opens its page.
  await page.waitForLoadState("networkidle");
};
const staff = (page: Page, role: string) => sign(page, role + "@academy.test", process.env["PREVIEW_" + role.toUpperCase()]!);

test("Office: classrooms, registration, the day's follow-up, class visits, and the administration's view of it all", async ({ browser }) => {
  test.setTimeout(90_000);
  const open = async () => (await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } })).newPage();
  const [admin, secretary, head] = [await open(), await open(), await open()];
  await staff(admin, "admin");
  // The administration adds a classroom with two seats, a group in it now, and a department.
  await admin.goto("/lms/admin#Classrooms");
  await admin.getByRole("button", { name: "Add a classroom" }).click();
  await admin.getByLabel("Classroom number").fill("31");
  await admin.getByLabel("Seats").fill("2");
  await admin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(admin.locator(".room-card", { hasText: "Classroom 31" })).toContainText("2 seats");
  const d = await (await admin.request.get("/api/academy")).json();
  // Its own teacher and learner: the shared ones may have a class now from another test.
  await act(admin, { action: "account", name: "Office learner", email: "office-learner@example.test", password: "Office-learner-2026", role: "student" });
  await act(admin, { action: "account", name: "Office teacher", email: "office-teacher@example.test", password: "Office-teacher-2026", role: "teacher" });
  d.users = (await (await admin.request.get("/api/academy")).json()).users;
  const teacher = d.users.find((u: any) => u.name === "Office teacher").id;
  const pupil = d.users.find((u: any) => u.name === "Office learner").id;
  const id = (role: string) => d.users.find((u: any) => u.role === role).id;
  const room = d.rows.find((r: any) => r.kind === "room" && r.title === "31").id;
  const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
  await act(admin, {
    action: "planGroup", teacher, title: "Office group", program: "Speaking", students: [pupil],
    slots: [{ start: at(0.02), end: at(50) }], name: "Office class", room,
  });
  await act(admin, { action: "saveDepartment", title: "Speaking", ref: id("head"), items: ["Speaking"] });

  // The secretary registers a learner with a parent, into the last seat.
  await staff(secretary, "secretary");
  await secretary.goto("/lms/secretary#Register%20a%20student");
  await secretary.getByLabel("Learner's name").fill("New learner");
  await secretary.getByLabel("Email (for signing in)").first().fill("office-new-learner@example.test");
  const password = await secretary.getByLabel("First password").first().inputValue();
  expect(password.length).toBeGreaterThanOrEqual(12);
  await secretary.getByLabel("Parent's name").fill("New parent");
  await secretary.getByLabel("Email (for signing in)").nth(1).fill("office-new-parent@example.test");
  await secretary.getByLabel(/^Group/).selectOption({ label: "Office group · Classroom 31 · 1/2" });
  await secretary.getByRole("button", { name: "Register the student" }).click();
  await expect(secretary.getByRole("status").filter({ hasText: "Registered" })).toContainText(password);
  await expect(secretary.locator("table tr", { hasText: "New learner" })).toContainText("New parent");
  // The new learner signs in and reads where to go.
  const learner = await open();
  await sign(learner, "office-new-learner@example.test", password);
  await learner.goto("/lms/student#Class%20schedule");
  await expect(learner.locator("#content")).toContainText("Classroom 31");

  // Registrations sent together, as from several desks, are all saved.
  const many = await Promise.all([1, 2, 3, 4].map((n) => secretary.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    data: { action: "registerStudent", student: { name: "Desk " + n, email: "desk-" + n + "@example.test", password: "Desk-learner-2026", phone: "" } },
  })));
  expect(many.map((r) => r.status())).toEqual([200, 200, 200, 200]);

  // The day's board: the teacher came, the attendance is missing.
  await secretary.goto("/lms/secretary#Classes%20and%20attendance");
  await secretary.reload();
  const row = secretary.locator(".day-board tr", { hasText: "Office group" });
  await expect(row).toContainText("Classroom 31");
  await expect(row).toContainText("Not taken yet");
  await row.getByRole("button", { name: "Late" }).click();
  await expect(row.getByRole("button", { name: "Late" })).toHaveAttribute("aria-pressed", "true");
  await row.getByRole("button", { name: "Remind the teacher" }).click();
  await expect(row).toContainText("Reminded 1×");
  await act(secretary, { action: "create", kind: "payment", title: "x", amount: 1 }, 403);

  // The head of department sees the class and records a visit.
  await staff(head, "head");
  await head.goto("/lms/head#Class%20visits");
  await head.locator("form select").selectOption({ index: 1 });
  await head.getByLabel("Mark out of 100").fill("91");
  await head.getByLabel("Notes").fill("A clear, lively class");
  await head.getByRole("button", { name: "Save the visit" }).click();
  await expect(head.locator("table tr", { hasText: "91/100" })).toContainText("A clear, lively class");
  await head.goto("/lms/head#Classes%20and%20attendance");
  await expect(head.locator(".day-board tr", { hasText: "Office group" })).toContainText("Late");
  await expect(head.locator(".day-board td button")).toHaveCount(0);

  // The administration sees the work of both.
  await admin.goto("/lms/admin#Secretariat%20work");
  await admin.reload();
  await expect(admin.locator("table tr", { hasText: "Student registration" }).filter({ hasText: "New learner" })).toHaveCount(1);
  await expect(admin.locator("table tr", { hasText: "Teacher's arrival" })).toContainText("Late");
  await admin.goto("/lms/admin#Departments");
  await expect(admin.locator("table tr", { hasText: "91/100" })).toContainText("A clear, lively class");
});
