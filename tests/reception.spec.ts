import { test, expect, type Page } from "@playwright/test";
const base = "http://127.0.0.1:" + (process.env.E2E_PORT || 3215);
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
const open = async (page: Page, role: string, name: string) => {
  await page.goto("about:blank");
  await page.goto("/lms/" + role + "#" + encodeURIComponent(name));
};
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true }).click();

test("Reception: an inquiry becomes a learner, who reserves a book and subscribes monthly", async ({ browser }) => {
  test.setTimeout(150_000);
  const tab = async () => (await browser.newContext({ baseURL: base, viewport: { width: 1360, height: 900 } })).newPage();
  const [secretary, acc, parent] = [await tab(), await tab(), await tab()];
  await sign(secretary, "secretary@academy.test", process.env.PREVIEW_SECRETARY!);
  await open(secretary, "secretary", "Inquiries");
  await secretary.getByRole("button", { name: "New inquiry" }).click();
  await secretary.getByLabel("Learner's name").fill("Inquiry learner");
  await secretary.getByLabel(/^Guardian's name/).fill("Inquiry parent");
  await secretary.getByLabel(/^Phone/).fill("+201000000777");
  await save(secretary);
  const line = secretary.locator("table tr", { hasText: "Inquiry learner" });
  await expect(line).toContainText("New inquiry");
  await secretary.getByRole("button", { name: "Record a contact · Inquiry learner" }).click();
  await secretary.getByLabel("What was said").fill("Wants the evening shift");
  await secretary.getByLabel(/^Next follow-up/).fill("2030-01-05");
  await save(secretary);
  await expect(line).toContainText("Contacted");

  // The registration starts from the inquiry and closes it.
  await secretary.getByRole("button", { name: "Register · Inquiry learner" }).click();
  await expect(secretary.getByLabel("Learner's name")).toHaveValue("Inquiry learner");
  await expect(secretary.getByLabel("Parent's name")).toHaveValue("Inquiry parent");
  await secretary.getByLabel("Email (for signing in)").first().fill("inquiry-learner@example.test");
  await secretary.getByLabel("Email (for signing in)").last().fill("inquiry-parent@example.test");
  await secretary.getByLabel("First password").last().fill("Inquiry-parent-2026");
  await secretary.locator("form button.primary").last().click();
  await expect(secretary.getByText("Registered. Give the family these sign-in details:")).toBeVisible();
  await secretary.getByRole("button", { name: "Back to the inquiries" }).click();
  await secretary.getByRole("combobox", { name: "Status" }).selectOption("Registered");
  await expect(line).toContainText("Registered");

  // The accountant adds a book and a subscription.
  await sign(acc, "accountant@academy.test", process.env.PREVIEW_ACCOUNTANT!);
  await open(acc, "accountant", "Fee items");
  await acc.getByRole("button", { name: "New fee item" }).click();
  await acc.getByLabel("Name").fill("Reception book");
  await acc.getByLabel("Type").selectOption("Books");
  await acc.getByLabel("Usual amount").fill("120");
  await save(acc);
  await expect(acc.locator("table tr", { hasText: "Reception book" })).toBeVisible();
  await open(acc, "accountant", "Monthly subscriptions");
  await acc.getByRole("button", { name: "New subscription" }).click();
  await acc.getByLabel(/^For/).selectOption({ label: "Inquiry learner" });
  await acc.getByLabel("Monthly amount").fill("650");
  await save(acc);
  await expect(acc.locator("table tr", { hasText: "Inquiry learner" })).toContainText("650");

  // The secretary reserves two copies, confirms and hands them over.
  await open(secretary, "secretary", "Book reservations");
  await secretary.getByRole("button", { name: "New reservation" }).click();
  await secretary.getByLabel(/^Learner/).selectOption({ label: "Inquiry learner" });
  await secretary.getByLabel(/^Book/).selectOption({ label: "Reception book · 120 EGP" });
  await secretary.getByLabel("Quantity").fill("2");
  await save(secretary);
  await secretary.getByRole("button", { name: /^Confirm the order · Inquiry learner/ }).click();
  const order = secretary.locator("table tr", { hasText: "Reception book" });
  await expect(order).toContainText("Not paid yet");
  await secretary.getByRole("button", { name: /^Hand over · Inquiry learner/ }).click();
  await secretary.getByRole("combobox", { name: "Status" }).selectOption("Handed over");
  await expect(order).toContainText("240");

  // The parent finds both invoices.
  await sign(parent, "inquiry-parent@example.test", "Inquiry-parent-2026");
  await open(parent, "parent", "Invoices");
  await expect(parent.locator(".account-tiles").first()).toContainText("890");
});
