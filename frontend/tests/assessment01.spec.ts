import { test, expect } from "@playwright/test";

test.describe("RouteSphere Assessment 01 - Logistics Frontend", () => {

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("01 - Dispatcher dashboard loads", async ({ page }) => {
    await expect(
      page.getByRole("heading", { name: "Good morning, Dispatcher" })
    ).toBeVisible();

    await expect(page.getByText("Live fleet overview")).toBeVisible();
    await expect(page.getByText("Recent shipments")).toBeVisible();
  });

  test("02 - Driver workspace loads", async ({ page }) => {
    await page.locator(".role-control select").selectOption("Driver");

    await expect(
      page.getByRole("heading", { name: "My delivery tasks" })
    ).toBeVisible();

    await expect(page.getByText("Today's assignments")).toBeVisible();
  });

  test("03 - Warehouse workspace loads", async ({ page }) => {
    await page.locator(".role-control select").selectOption("Warehouse");

    await expect(
      page.getByRole("heading", { name: "Warehouse dashboard" })
    ).toBeVisible();

    await expect(page.getByText("Warehouse inventory")).toBeVisible();
  });

  test("04 - Customer portal loads", async ({ page }) => {
    await page.locator(".role-control select").selectOption("Customer");

    await expect(
      page.getByRole("heading", { name: "Your deliveries" })
    ).toBeVisible();

    await expect(page.getByText("CUSTOMER ACCOUNT")).toBeVisible();
  });

  test("05 - Fleet administrator workspace loads", async ({ page }) => {
    await page.locator(".role-control select").selectOption("Fleet Admin");

    await expect(
      page.getByRole("heading", { name: "Fleet management" })
    ).toBeVisible();

    await expect(page.getByText("Vehicle registry")).toBeVisible();
  });

  test("06 - Dispatcher can open shipment management", async ({ page }) => {
    await page.locator(".nav-button").filter({ hasText: "Shipments" }).click();

    await expect(
      page.getByRole("heading", { name: "Shipments", exact: true })
    ).toBeVisible();

    await expect(page.getByText("RS-10482")).toBeVisible();
  });

  test("07 - Dispatcher can create a shipment", async ({ page }) => {
    await page.locator(".nav-button").filter({ hasText: "Shipments" }).click();
    await page.getByRole("button", { name: "New shipment" }).click();

    await page.getByLabel("Customer / recipient").fill("Playwright Test Customer");
    await page.getByLabel("Origin").fill("Indore");
    await page.getByLabel("Destination").fill("Bhopal");

    await page.getByRole("button", { name: "Create shipment" }).click();

    await expect(
      page.getByText("Playwright Test Customer")
    ).toBeVisible();
  });

  test("08 - Shipment status can be updated in demo state", async ({ page }) => {
    await page.locator(".nav-button").filter({ hasText: "Shipments" }).click();

    await page.locator(".row-action").first().click();

    await page.locator(".modal select").selectOption("Delivered");

    await page.getByRole("button", { name: "Save status" }).click();

    await expect(
      page.getByText("RS-10482 updated to Delivered.")
    ).toBeVisible();
  });

  test("09 - Tracking page displays shipment information", async ({ page }) => {
    await page.locator(".nav-button").filter({ hasText: "Tracking" }).click();

    await expect(
      page.getByRole("heading", { name: "Shipment tracking" })
    ).toBeVisible();

    await expect(page.getByText("RS-10482")).toBeVisible();
  });

  test("10 - AI assistant returns a simulated response", async ({ page }) => {
    await page.getByRole("button", { name: "AI Assistant" }).click();

    await page.locator("textarea").fill("Which shipments are delayed?");

    await page.getByRole("button", { name: "Send" }).click();

    await expect(
      page.getByText(/I found .* shipment/)
    ).toBeVisible({ timeout: 15000 });

    await expect(page.getByText("References", { exact: true })).toBeVisible();
  });

  test("11 - AI assistant can be disabled", async ({ page }) => {
    await page.getByRole("button", { name: "AI Assistant" }).click();

    await page.getByRole("button", { name: "Disable assistant" }).click();

    await expect(
      page.getByText("Assistant disabled", { exact: true })
    ).toBeVisible();
  });

  test("12 - Shipment search filters records", async ({ page }) => {
    await page.locator(".nav-button").filter({ hasText: "Shipments" }).click();

    await page.locator(".table-search").fill("RS-10482");

    await expect(page.getByText("RS-10482")).toBeVisible();
    await expect(page.getByText("RS-10483")).not.toBeVisible();
  });

});
