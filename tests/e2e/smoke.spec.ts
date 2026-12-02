import { expect, test } from "@playwright/test";

/**
 * Smoke: sign in and see Overview.
 * NEEDS THE BACKEND: a running Rust API and a learner account that has finished
 * Learner Setup (E2E_EMAIL / E2E_PASSWORD). Skipped when credentials are not set.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.describe("@backend smoke", () => {
  test.skip(!email || !password, "Set E2E_EMAIL and E2E_PASSWORD for a seeded learner (requires the API).");

  test("sign in, then see Overview", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByLabel("Email").fill(email!);
    await page.getByLabel("Password", { exact: true }).fill(password!);
    await page.getByRole("button", { name: "Sign In" }).click();

    await page.waitForURL(/\/home$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Good (morning|afternoon|evening)|Welcome)/);
    await expect(page.getByText("Small progress is still progress.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Daily Goals" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
