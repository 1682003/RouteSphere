import { test, expect } from "@playwright/test";
import path from "path";

const output = (name: string) =>
  path.join(process.cwd(), "evidence", "assessment-01", name);

test("Capture Assessment 01 screenshots", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Good morning, Dispatcher" })).toBeVisible();
  await page.screenshot({ path: output("01-dispatcher-dashboard.png"), fullPage: true });

  await page.locator(".nav-button").filter({ hasText: "Shipments" }).click();
  await expect(page.getByText("RS-10482")).toBeVisible();
  await page.screenshot({ path: output("02-shipment-management.png"), fullPage: true });

  await page.locator(".role-control select").selectOption("Driver");
  await expect(page.getByRole("heading", { name: "My delivery tasks" })).toBeVisible();
  await page.screenshot({ path: output("03-driver-workspace.png"), fullPage: true });

  await page.locator(".role-control select").selectOption("Warehouse");
  await expect(page.getByRole("heading", { name: "Warehouse dashboard" })).toBeVisible();
  await page.screenshot({ path: output("04-warehouse-dashboard.png"), fullPage: true });

  await page.locator(".role-control select").selectOption("Customer");
  await expect(page.getByRole("heading", { name: "Your deliveries" })).toBeVisible();
  await page.screenshot({ path: output("05-customer-portal.png"), fullPage: true });

  await page.locator(".role-control select").selectOption("Dispatcher");
  await page.locator(".nav-button").filter({ hasText: "AI Assistant" }).click();
  await expect(page.getByRole("heading", { name: "AI logistics assistant" })).toBeVisible();
  await page.screenshot({ path: output("06-ai-assistant-demo.png"), fullPage: true });
});
