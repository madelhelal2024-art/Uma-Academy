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
  // Its scripts have started: a changed address now opens its page.
  await page.waitForLoadState("networkidle");
};
const staff = (page: Page, role: string) => sign(page, role + "@academy.test", process.env["PREVIEW_" + role.toUpperCase()]!);

test("Office: classrooms, registration, the learner's file and level, the day's follow-up, class visits, and the administration's view of it all", async ({ browser }) => {
  test.setTimeout(180_000);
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

  // The secretary registers a learner with a parent.
  await staff(secretary, "secretary");
  await secretary.goto("/lms/secretary#Register%20a%20student");
  await secretary.getByLabel("Learner's name").fill("New learner");
  await secretary.getByLabel(/^Program/).selectOption("Speaking");
  await secretary.getByLabel("Date of birth (optional)").fill("2016-02-03");
  await secretary.getByLabel("Nationality (optional)").fill("Indonesia");
  await secretary.getByLabel("Email (for signing in)").first().fill("office-new-learner@example.test");
  const password = await secretary.getByLabel("First password").first().inputValue();
  expect(password.length).toBeGreaterThanOrEqual(12);
  await secretary.getByLabel("Parent's name").fill("New parent");
  await secretary.getByLabel("Phone").nth(1).fill("+201000000000");
  await secretary.getByLabel("Email (for signing in)").nth(1).fill("office-new-parent@example.test");
  const parentPassword = await secretary.getByLabel("First password").nth(1).inputValue();
  await secretary.getByRole("button", { name: "Register the student" }).click();
  await expect(secretary.getByRole("status").filter({ hasText: "Registered" })).toContainText(password);
  await expect(secretary.locator("table tr", { hasText: "New learner" })).toContainText("New parent");

  // The learner's file: the passport, then the level test with its paper.
  const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
  await secretary.goto("/lms/secretary#Learner%20files");
  await expect(secretary.locator("table tr", { hasText: "New learner" })).toContainText(/Not tested yet.*File incomplete/);
  await secretary.getByRole("button", { name: "Open the file · New learner" }).click();
  await expect(secretary.getByText("The group opens after the head of department approves the level.")).toBeVisible();
  // A child: who to call, who collects them, and health alerts.
  await secretary.getByLabel(/^Emergency contact/).fill("Aunt, +201055555555");
  await secretary.getByLabel(/^Who may collect/).fill("Mother");
  await secretary.getByLabel(/^Health alerts/).fill("Nut allergy");
  await secretary.getByRole("button", { name: "Save", exact: true }).click();
  await expect(secretary.getByText("Still missing: Passport or ID · Personal photo · Birth certificate")).toBeVisible();
  await secretary.locator("[name=paper]").setInputFiles(pdf("passport.pdf"));
  await secretary.getByRole("button", { name: "Upload the document" }).click();
  const passport = secretary.locator("table tr", { hasText: "Passport or ID" }).getByRole("link", { name: "View" });
  await expect(passport).toBeVisible();
  const paperUrl = (await passport.getAttribute("href"))!;
  await secretary.getByLabel(/^Test paper/).setInputFiles(pdf("test.pdf"));
  await secretary.getByLabel("Mark out of 100").fill("72");
  await secretary.getByLabel("Proposed level").selectOption("Level 2");
  await secretary.getByRole("button", { name: "Send for approval" }).click();
  await expect(secretary.getByText("The head of department is reviewing the level.")).toBeVisible();

  // The head reads the paper, not the passport, and changes the level.
  await staff(head, "head");
  await head.goto("/lms/head#Level%20approvals");
  const card = head.getByRole("region", { name: "New learner" });
  await expect(card).toContainText("72/100");
  expect((await head.request.get((await card.getByRole("link", { name: "Test paper" }).getAttribute("href"))!)).status()).toBe(200);
  expect((await head.request.get(paperUrl)).status()).toBe(403);
  await card.getByLabel("Approved level").selectOption("Level 3");
  await expect(card.getByRole("button", { name: "Approve the level" })).toBeDisabled();
  await card.getByLabel("Notes").fill("Reads very well");
  await card.getByRole("button", { name: "Approve the level" }).click();
  await expect(head.locator("table tr", { hasText: "New learner" })).toContainText("Waiting for a group");

  // The secretary places the learner in the last seat.
  await secretary.reload();
  await expect(secretary.locator("table tr", { hasText: "New learner" })).toContainText(/Took the test.*Level 3/);
  await secretary.getByRole("button", { name: "Open the file · New learner" }).click();
  await secretary.getByLabel(/^Group/).selectOption({ label: "Office group · Classroom 31 · 1/2" });
  await secretary.getByRole("button", { name: "Place in the group" }).click();
  await expect(secretary.locator(".tag", { hasText: "Active" }).first()).toBeVisible();

  // The new learner signs in and reads where to go.
  const learner = await open();
  await sign(learner, "office-new-learner@example.test", password);
  await learner.goto("/lms/student#Class%20schedule");
  await expect(learner.locator("#content")).toContainText("Classroom 31");

  // The parent reads the file and asks to correct the nationality.
  const parent = await open();
  await sign(parent, "office-new-parent@example.test", parentPassword);
  await parent.goto("/lms/parent#Learner%20file");
  await expect(parent.locator(".file-facts")).toContainText("Level 3");
  expect((await parent.request.get(paperUrl)).status()).toBe(200);
  await parent.getByRole("button", { name: "Ask to correct details" }).click();
  await parent.getByLabel("Nationality (optional)").fill("Malaysia");
  await parent.getByRole("button", { name: "Send the request" }).click();
  await expect(parent.locator("table tr", { hasText: "Malaysia" })).toContainText("New");
  await secretary.goto("/lms/secretary#Data%20change%20requests");
  await secretary.reload();
  await secretary.getByRole("button", { name: "Approve · New learner" }).click();
  await expect(secretary.locator("table tr", { hasText: "Malaysia" })).toContainText("Approved");

  // Registrations sent together, as from several desks, are all saved.
  const many = await Promise.all([1, 2, 3, 4].map((n) => secretary.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    data: { action: "registerStudent", program: "Speaking", student: { name: "Desk " + n, email: "desk-" + n + "@example.test", password: "Desk-learner-2026", phone: "" } },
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
  await head.goto("/lms/head#Class%20visits");
  await head.locator("form select").selectOption({ index: 1 });
  await head.getByLabel("Mark out of 100").fill("91");
  await head.getByLabel("Notes").fill("A clear, lively class");
  await head.getByRole("button", { name: "Save the visit" }).click();
  await expect(head.locator("table tr", { hasText: "91/100" })).toContainText("A clear, lively class");
  await head.goto("/lms/head#Classes%20and%20attendance");
  await expect(head.locator(".day-board tr", { hasText: "Office group" })).toContainText("Late");
  await expect(head.locator(".day-board td button")).toHaveCount(0);

  // The teacher reads the health alert, marks one learner late, and writes to the family.
  const master = await open();
  await sign(master, "office-teacher@example.test", "Office-teacher-2026");
  await master.goto("/lms/teacher#Learner%20follow-up");
  await master.getByRole("button", { name: "Add a note" }).click();
  await master.getByLabel(/^Group/).selectOption({ label: "Office group" });
  await master.getByLabel(/^Learner/).selectOption({ label: "New learner" });
  await master.getByLabel("Lesson or skill").fill("Greetings");
  await master.getByLabel(/^Mark out of 100/).fill("95");
  await master.getByRole("button", { name: "Save", exact: true }).click();
  await expect(master.locator("table tr", { hasText: "Greetings" })).toContainText("95/100");
  await master.getByRole("button", { name: "Behaviour", exact: true }).click();
  await master.getByRole("button", { name: "Add a note" }).click();
  await master.getByLabel(/^Group/).selectOption({ label: "Office group" });
  await master.getByLabel(/^Learner/).selectOption({ label: "New learner" });
  await master.getByLabel(/^Type/).selectOption("Needs follow-up");
  await master.getByLabel(/^What happened/).fill("Came without the book");
  await master.getByRole("button", { name: "Save", exact: true }).click();
  await expect(master.locator("table tr", { hasText: "Came without the book" })).toContainText("New case");
  const seen = await (await master.request.get("/api/academy")).json();
  const child = seen.users.find((u: any) => u.name === "New learner").id;
  expect(seen.rows.find((r: any) => r.kind === "safety" && r.student === child).health).toBe("Nut allergy");
  const held = seen.rows.find((r: any) => r.kind === "session" && r.title.startsWith("Office class"));
  await act(master, { action: "create", kind: "attendance", course: held.course, student: child, ref: held.id, status: "Late" });

  // The secretary shares the case; the parent reads both notes and answers.
  await secretary.goto("/lms/secretary#Learner%20follow-up");
  await secretary.reload();
  await secretary.getByRole("button", { name: "Follow the case · New learner" }).click();
  await secretary.getByLabel("Share with the parents now").check();
  await secretary.getByRole("button", { name: "Save", exact: true }).click();
  await expect(secretary.locator("table tr", { hasText: "Came without the book" })).toContainText("Shared with the parents");
  await parent.goto("/lms/parent#Learner%20follow-up");
  await parent.reload();
  await expect(parent.locator("table tr", { hasText: "Greetings" })).toContainText("95/100");
  await parent.getByRole("button", { name: "Behaviour", exact: true }).click();
  await parent.getByRole("button", { name: /^Write a reply/ }).click();
  await parent.getByLabel("Text of the reply").fill("It is in the bag now");
  await parent.getByRole("button", { name: "Send", exact: true }).click();
  await expect(parent.locator("table tr", { hasText: "Came without the book" })).toContainText("It is in the bag now");

  // The month's sheet counts the late learner as one who came.
  await secretary.goto("/lms/secretary#Monthly%20attendance");
  await secretary.reload();
  await secretary.getByLabel(/^Group/).selectOption({ label: "Office group" });
  await expect(secretary.locator(".month-sheet tbody tr", { hasText: "New learner" })).toContainText("100%");

  // The administration sees the work of both.
  await admin.goto("/lms/admin#Secretariat%20work");
  await admin.reload();
  await expect(admin.locator("table tr", { hasText: "Student registration" }).filter({ hasText: "New learner" })).toHaveCount(1);
  await expect(admin.locator("table tr", { hasText: "Teacher's arrival" })).toContainText("Late");
  await admin.goto("/lms/admin#Departments");
  await expect(admin.locator("table tr", { hasText: "91/100" })).toContainText("A clear, lively class");
});
