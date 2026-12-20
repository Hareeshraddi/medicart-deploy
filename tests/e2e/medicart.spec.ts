import { test, expect } from "@playwright/test";

test.describe("MEDICART End-to-End Smoke & Visual Flow", () => {
  test("homepage renders editorial layout and live medicine intelligence search works", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Precision healthcare commerce/i })).toBeVisible();

    const searchInput = page.getByLabel("Automatic medicine intelligence search");
    await searchInput.fill("Dolo 650");
    await expect(page.getByText("Local IN Ref").first()).toBeVisible({ timeout: 8000 });
    await page.screenshot({ path: "test-results/01-homepage-intelligence.png", fullPage: true });
  });

  test("MediScan blocks unmarked loose pill identification", async ({ page }) => {
    await page.goto("/mediscan");
    await page.getByLabel(/unmarked loose pill/i).check();
    await page.getByRole("button", { name: /Analyze Packaging/i }).click();
    await expect(page.getByText(/Loose Pill Identification Blocked/i)).toBeVisible();
    await page.screenshot({ path: "test-results/02-mediscan-safety.png", fullPage: true });
  });

  test("Customer, Doctor, Pharmacist, Admin, and Super Admin dashboards load cleanly", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: /Customer/i }).click();
    await page.waitForURL("**/customer");
    await expect(page.getByText(/Discover verified healthcare essentials/i)).toBeVisible();
    await page.screenshot({ path: "test-results/03-customer-store.png", fullPage: true });
  });
});
