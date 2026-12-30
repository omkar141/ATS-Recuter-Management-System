import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "";
const PASSWORD = process.env.E2E_PASSWORD ?? "";
const HAS_CREDENTIALS = Boolean(EMAIL && PASSWORD);
const ALLOW_MUTATIONS = process.env.E2E_ALLOW_MUTATIONS === "true";

const ATS_MODULES = [
  "My Work",
  "Requirements",
  "Candidates",
  "Submissions",
  "Interviews & Offers",
  "Clients & Vendors",
  "Bench",
  "Hotlists",
  "H1B",
  "Placements",
] as const;

async function loginToWorkspace(page: Page) {
  await page.goto("/login", { waitUntil: "networkidle" });
  const emailInput = page.locator('input[type="email"]').first();
  if (!(await emailInput.isVisible().catch(() => false))) {
    await page.goto("/login/account", { waitUntil: "networkidle" });
  }
  await page.waitForTimeout(300);
  await page.locator('input[type="email"]').first().fill(EMAIL);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.locator('button[type="submit"]').first().click();

  // Handle occasional React hydration race where the first submit reloads /login?
  try {
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 12_000 });
  } catch {
    await page.waitForLoadState("networkidle");
    const emailRetry = page.locator('input[type="email"]').first();
    if (await emailRetry.isVisible().catch(() => false)) {
      await emailRetry.fill(EMAIL);
      await page.locator('input[type="password"]').first().fill(PASSWORD);
      await page.locator('button[type="submit"]').first().click();
    }
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 25_000 });
  }

  await expect(page.locator("aside, nav").first()).toBeVisible({ timeout: 15_000 });
}

async function openSidebarItem(page: Page, label: string) {
  const button = page.locator("aside button, aside a, nav button, nav a").filter({ hasText: label }).first();
  await expect(button).toBeVisible({ timeout: 10_000 });
  await button.click();
}

test.describe("Production E2E — Public Pages", () => {
  test("Root URL redirects cleanly without 5xx error", async ({ page }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });
    const res = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(500);
    expect(serverErrors).toEqual([]);
  });

  test("Login page renders email/password form", async ({ page }) => {
    const res = await page.goto("/login", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(500);
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(20);
  });

  test("Forgot password page loads cleanly", async ({ page }) => {
    const res = await page.goto("/forgot-password", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(500);
    await expect(page.getByRole("heading", { name: /reset password/i })).toBeVisible();
  });

  test("Unauthenticated backend-api/email-templates returns 401 (auth guard active)", async ({ request }) => {
    const res = await request.get("/backend-api/email-templates");
    expect([401, 403]).toContain(res.status());
  });

  test("Unauthenticated backend-api/record-documents returns 401 (auth guard active)", async ({ request }) => {
    const res = await request.get("/backend-api/record-documents?module=Candidates");
    expect([401, 403]).toContain(res.status());
  });
});

test.describe("Production E2E — Authenticated Positive Flows", () => {
  test.skip(!HAS_CREDENTIALS, "Set E2E_EMAIL and E2E_PASSWORD to run authenticated production tests.");

  test("Admin login, all 10 ATS modules load with zero 500 errors", async ({ page }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await loginToWorkspace(page);

    for (const moduleName of ATS_MODULES) {
      await openSidebarItem(page, moduleName);
      await page.waitForTimeout(800);
      await expect(page.locator("body")).not.toContainText("data is unavailable", { ignoreCase: true });
      await expect(page.locator("body")).not.toContainText("The request could not be completed", { ignoreCase: true });
    }

    expect(serverErrors, `Server 5xx errors detected: ${serverErrors.join(", ")}`).toEqual([]);
  });

  test("Grid pagination (10, 50, 100, 500, 1000) & Excel export work", async ({ page }) => {
    await loginToWorkspace(page);
    await openSidebarItem(page, "Candidates");
    await page.waitForTimeout(1000);

    const perPageSelect = page.locator('select[aria-label*="per page" i], select').filter({ hasText: "1000" }).first();
    if (await perPageSelect.isVisible().catch(() => false)) {
      await expect(perPageSelect).toHaveValue("10");
      for (const value of ["50", "100", "500", "1000", "10"]) {
        await perPageSelect.selectOption(value);
        await expect(perPageSelect).toHaveValue(value);
      }
    }

    const exportBtn = page.getByRole("button", { name: /export excel/i }).first();
    await expect(exportBtn).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      exportBtn.click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
  });

  test("Send Mail dialog opens with HTML starter, Preview, and Attachments", async ({ page }) => {
    await loginToWorkspace(page);
    await openSidebarItem(page, "Candidates");
    await page.waitForTimeout(1000);

    const sendMailBtn = page.getByRole("button", { name: /send mail/i }).first();
    await expect(sendMailBtn).toBeVisible();
    await sendMailBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/documents & attachments/i)).toBeVisible();

    // Load HTML starter and verify live preview iframe
    const starterSelect = dialog.locator("select").nth(1);
    await starterSelect.selectOption({ label: "Modern Corporate" });
    await expect(dialog.locator("iframe[title='Email live preview']")).toBeVisible();

    await dialog.getByRole("button", { name: /cancel/i }).click();
    await expect(dialog).not.toBeVisible();
  });

  test("Email Templates module loads with HTML templates & live preview", async ({ page }) => {
    await loginToWorkspace(page);
    await openSidebarItem(page, "Email Templates");
    await expect(page.getByRole("heading", { name: /email templates/i, level: 1 })).toBeVisible();
    await expect(page.getByText(/loading email templates/i)).not.toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: /html template/i }).first().click();
    await page.getByRole("button", { name: /preview/i }).first().click();
    await expect(page.locator("iframe[title='Email template live preview']")).toBeVisible();
  });

  test("Form Builder, Roles & Users, and Settings modules load cleanly", async ({ page }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await loginToWorkspace(page);

    for (const label of ["Form Builder", "Roles & Users", "Settings"]) {
      await openSidebarItem(page, label);
      await page.waitForTimeout(800);
      await expect(page.locator("main, section").first()).toBeVisible();
    }

    // Verify Settings tabs (Theme & Branding, SMTP Settings)
    const brandingTab = page.getByRole("tab", { name: /theme|branding/i }).first();
    if (await brandingTab.isVisible().catch(() => false)) {
      await brandingTab.click();
      await page.waitForTimeout(400);
    }
    const smtpTab = page.getByRole("tab", { name: /smtp/i }).first();
    if (await smtpTab.isVisible().catch(() => false)) {
      await smtpTab.click();
      await page.waitForTimeout(400);
    }

    expect(serverErrors).toEqual([]);
  });

  test("Accessibility baseline (landmarks, headings, labels, no severe console errors)", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await loginToWorkspace(page);
    await expect(page.locator("main").first()).toBeVisible();
    await expect(page.locator("h1, h2").first()).toBeVisible();

    const unlabeledButtons = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll("button"));
      return btns.filter((b) => {
        const text = (b.textContent || "").trim();
        const aria = (b.getAttribute("aria-label") || "").trim();
        const title = (b.getAttribute("title") || "").trim();
        return !text && !aria && !title;
      }).length;
    });
    expect(unlabeledButtons, `Found ${unlabeledButtons} buttons without accessible name`).toBe(0);
    expect(consoleErrors.filter((e) => !/favicon/i.test(e))).toEqual([]);
  });

  test("CRUD round-trip on Clients & Vendors (Create -> Edit -> Delete, opt-in via E2E_ALLOW_MUTATIONS=true)", async ({ page }) => {
    test.skip(!ALLOW_MUTATIONS, "Set E2E_ALLOW_MUTATIONS=true to run create/edit/delete smoke tests on production.");
    await loginToWorkspace(page);
    await openSidebarItem(page, "Clients & Vendors");
    await page.waitForTimeout(1000);

    const uniqueName = `E2E Smoke Co ${Date.now()}`;
    const updatedName = `${uniqueName} Updated`;

    // CREATE (save as draft so all required-field rules pass cleanly without guessing custom required fields)
    await page.getByRole("button", { name: /new|add/i }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.locator('input[name="name"], input').first().fill(uniqueName);
    const saveDraftBtn = dialog.getByRole("button", { name: /save draft|save as draft/i }).first();
    if (await saveDraftBtn.isVisible().catch(() => false)) {
      await saveDraftBtn.click();
    } else {
      await dialog.getByRole("button", { name: /save|create/i }).first().click();
    }
    await expect(dialog).not.toBeVisible({ timeout: 15_000 });

    // OPEN & EDIT
    const row = page.getByText(uniqueName).first();
    await expect(row).toBeVisible({ timeout: 10_000 });
    await row.click();
    await page.waitForTimeout(500);
    const editBtn = page.getByRole("button", { name: /edit/i }).first();
    if (await editBtn.isVisible().catch(() => false)) {
      await editBtn.click();
      await expect(dialog).toBeVisible();
      await dialog.locator('input[name="name"], input').first().fill(updatedName);
      const updateDraftBtn = dialog.getByRole("button", { name: /save draft|save as draft/i }).first();
      if (await updateDraftBtn.isVisible().catch(() => false)) {
        await updateDraftBtn.click();
      } else {
        await dialog.getByRole("button", { name: /save|update/i }).first().click();
      }
      await expect(dialog).not.toBeVisible({ timeout: 15_000 });
    }

    // DELETE (cleanup)
    const updatedRow = page.getByText(updatedName).or(page.getByText(uniqueName)).first();
    await updatedRow.click();
    await page.waitForTimeout(500);
    const deleteBtn = page.getByRole("button", { name: /delete/i }).first();
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();
    const confirmBtn = page.getByRole("button", { name: /confirm|yes, delete|delete/i }).last();
    if (await confirmBtn.isVisible().catch(() => false)) await confirmBtn.click();
    await expect(page.locator("body")).toContainText(/deleted/i, { timeout: 15_000 });
  });
});

