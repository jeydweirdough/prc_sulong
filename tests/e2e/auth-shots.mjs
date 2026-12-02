// Dev-only: logged-out auth/onboarding screenshots at 390 px (fresh context, no cookies).
// Usage: node auth-shots.mjs <outDir> [--dark]   (web on :3000)
import { chromium } from "@playwright/test";
import fs from "node:fs";

const out = process.argv[2] || "../../.devdata/shots/auth";
const dark = process.argv.includes("--dark");
fs.mkdirSync(out, { recursive: true });
const BASE = "http://localhost:3000";
const sfx = dark ? "-dark" : "";

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: dark ? "dark" : "light",
});
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));

async function shot(name, path, { wait = 1000 } = {}) {
  if (path) await page.goto(BASE + path, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}${sfx}.png` });
  console.log("shot", name, page.url());
}

await shot("splash-to-onboarding", "/", { wait: 2500 });
await shot("onboarding-1", "/onboarding");
await page.getByRole("button", { name: "Next" }).click();
await shot("onboarding-2", null, { wait: 900 });
await page.keyboard.press("Tab");
await page.getByRole("region", { name: "Introducing Sulong" }).focus();
await page.keyboard.press("ArrowRight");
await shot("onboarding-3", null, { wait: 900 });
await page.getByRole("button", { name: "Get Started" }).click();
await page.waitForURL(/\/welcome$/);
await shot("welcome", null, { wait: 1000 });
console.log("seen =", await page.evaluate(() => localStorage.getItem("sulong-onboarded")));
await shot("splash-returning", "/", { wait: 2500 });
await shot("sign-up", "/sign-up");
await shot("sign-in", "/sign-in");
await page.getByRole("button", { name: "Sign In" }).click();
await shot("sign-in-errors", null, { wait: 500 });
await shot("forgot-password", "/forgot-password");
await page.getByLabel("Email").fill("nobody@example.test");
await page.getByRole("button", { name: "Send Link" }).click();
await shot("forgot-sent", null, { wait: 1500 });
await shot("reset-password", "/reset-password?token=abc");
await shot("reset-missing", "/reset-password");
await shot("verify-email", "/verify-email?new=1", { wait: 1500 });
await browser.close();
