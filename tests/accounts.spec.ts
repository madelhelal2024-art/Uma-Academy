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
  await page.waitForLoadState("networkidle");
};
const staff = (page: Page, role: string) => sign(page, role + "@academy.test", process.env["PREVIEW_" + role.toUpperCase()]!);
const open = async (page: Page, role: string, name: string) => {
  await page.goto("about:blank");
  await page.goto("/lms/" + role + "#" + encodeURIComponent(name));
};

test("Accountant: fees from the plan to the receipt, and pay from the contract to the payment", async ({ browser }) => {
  test.setTimeout(120_000);
  const tab = async () => (await browser.newContext({ baseURL: base, viewport: { width: 1360, height: 900 } })).newPage();
  const [admin, acc, teacher] = [await tab(), await tab(), await tab()];
  await staff(admin, "admin");
  // Its own teacher and learner, so other tests' records do not matter.
  await act(admin, { action: "account", name: "Paid teacher", email: "paid-teacher@example.test", password: "Paid-teacher-2026", role: "teacher" });
  await act(admin, { action: "account", name: "Fee learner", email: "fee-learner@example.test", password: "Fee-learner-2026", role: "student" });

  // The administration sets the contract; the accountant cannot.
  await open(admin, "admin", "Teacher contracts");
  await admin.getByRole("button", { name: "New contract" }).click();
  await admin.locator("form select").first().selectOption({ label: "Paid teacher" });
  await admin.getByLabel("Pay basis").selectOption("Monthly salary");
  await admin.getByLabel("Amount (per class, hour or month)").fill("5000");
  await admin.getByLabel("Deductions follow").selectOption("Class follow-up");
  await admin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(admin.locator("table tr", { hasText: "Paid teacher" })).toContainText("5,000");

  await staff(acc, "accountant");
  await open(acc, "accountant", "Teacher contracts");
  await expect(acc.locator("table tr", { hasText: "Paid teacher" })).toBeVisible();
  await expect(acc.getByRole("button", { name: "New contract" })).toHaveCount(0);

  // Setup: two fee items and a plan in two installments.
  await open(acc, "accountant", "Fee items");
  for (const [name, type, amount] of [["Term tuition", "Tuition", "1200"], ["Course books", "Books", "200"]]) {
    await acc.getByRole("button", { name: "New fee item" }).click();
    await acc.getByLabel("Name").fill(name);
    await acc.getByLabel("Type").selectOption(type);
    await acc.getByLabel("Usual amount").fill(amount);
    await acc.getByRole("button", { name: "Save", exact: true }).click();
    await expect(acc.locator("table tr", { hasText: name })).toBeVisible();
  }
  await open(acc, "accountant", "Fee plans");
  await acc.getByRole("button", { name: "New fee plan" }).click();
  await acc.getByLabel("Name").fill("Term plan");
  await acc.getByLabel("Number of installments").fill("2");
  await acc.getByRole("checkbox", { name: /Term tuition/ }).check();
  await acc.getByRole("checkbox", { name: /Course books/ }).check();
  await acc.getByRole("button", { name: "Save", exact: true }).click();
  await expect(acc.locator("table tr", { hasText: "Term plan" })).toContainText("1,400");

  // The learner takes the plan, then pays part of the first invoice.
  await open(acc, "accountant", "Student fees");
  await acc.getByRole("button", { name: "Open the statement · Fee learner" }).click();
  await acc.getByRole("button", { name: "Fee plan" }).click();
  await acc.getByRole("button", { name: "Add the plan's fees" }).click();
  await expect(acc.locator("table tr", { hasText: "Term tuition 1/2" })).toContainText("INV-");
  await acc.getByRole("button", { name: /^Record a payment · INV-/ }).first().click();
  const total = Number(await acc.getByLabel("Amount").inputValue());
  expect([600, 800]).toContain(total);
  await acc.getByLabel("Amount").fill("100");
  await acc.getByRole("button", { name: "Record and issue a receipt" }).click();
  await expect(acc.locator("table tr", { hasText: /UMA-\d{4}-\d{5}/ })).toContainText("100");
  await expect(acc.locator(".account-tiles")).toContainText("1,300");

  // The learner reads the invoices and what is left of them.
  const learner = await tab();
  await sign(learner, "fee-learner@example.test", "Fee-learner-2026");
  await open(learner, "student", "Invoices");
  await expect(learner.locator(".account-tiles")).toContainText("1,300");
  await expect(learner.locator("table tr", { hasText: "Term tuition 1/2" })).toContainText("INV-");
  await expect(learner.getByRole("button", { name: /Record a payment/ })).toHaveCount(0);

  // The month's payroll: calculated by the accountant, approved by the
  // administration, then paid. The month's last classes may still be ahead
  // for other tests' teachers, but only those with a contract count.
  await open(acc, "accountant", "Payroll");
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }).slice(0, 7);
  await acc.locator("input[type=month]").fill(month);
  await acc.getByRole("button", { name: "Calculate the month" }).click();
  const slip = acc.locator("table tr", { hasText: "Paid teacher" });
  await expect(slip).toContainText("5,000");
  await acc.getByRole("button", { name: "Send for approval" }).click();
  await expect(slip).toContainText("Waiting for approval");
  await open(admin, "admin", "Payroll");
  await admin.locator("input[type=month]").fill(month);
  await admin.getByRole("button", { name: "Approve · Paid teacher" }).click();
  await expect(admin.locator("table tr", { hasText: "Paid teacher" })).toContainText("to be paid");
  await open(acc, "accountant", "Payroll");
  await acc.locator("input[type=month]").fill(month);
  await acc.getByRole("button", { name: "Pay · Paid teacher" }).click();
  await acc.getByRole("button", { name: "Record the payment" }).click();
  await expect(slip.locator(".tag", { hasText: "Paid" })).toBeVisible();

  // The teacher reads the paid statement, and has no invoice to send.
  await sign(teacher, "paid-teacher@example.test", "Paid-teacher-2026");
  await open(teacher, "teacher", "Earnings");
  await expect(teacher.locator(".pay-invoices")).toContainText("5,000");
  await expect(teacher.getByRole("button", { name: "Send the invoice" })).toHaveCount(0);
  await act(teacher, { action: "payrollPrepare", month }, 400);
  await act(acc, { action: "account", name: "x", email: "x@example.test", password: "Some-password-1", role: "admin" }, 403);
});
