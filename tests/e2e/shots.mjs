// Dev-only screenshot harness: signs up a fresh learner and captures mobile screens.
// Usage: node shots.mjs <outDir> [paths...]   (web on :3000, API on :8080)
import { chromium } from "@playwright/test";
import fs from "node:fs";

const out = process.argv[2] || "../../.devdata/shots";
const extra = process.argv.slice(3);
fs.mkdirSync(out, { recursive: true });
const BASE = "http://localhost:3000";

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();

async function shot(name, path, { full = true, wait = 1200 } = {}) {
  await page.goto(BASE + path, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  console.log("shot", name, page.url());
}

await shot("signin", "/sign-in");

// Fresh learner via the API through the web proxy, sharing the browser's cookies.
const req = ctx.request;
const csrf = async () => (await (await req.get(`${BASE}/api/v1/auth/csrf`)).json()).csrf_token;
let t = await csrf();
const email = `shots-${Date.now()}@example.test`;
let r = await req.post(`${BASE}/api/v1/auth/sign-up`, { headers: { "x-csrf-token": t }, data: { email, password: "shots-pass-123456", display_name: "Maria Santos" } });
console.log("signup", r.status());
t = await csrf();
const specs = await (await req.get(`${BASE}/api/v1/catalog/specializations`)).json();
const spec = specs.find((s) => s.name.includes("English")) ?? specs[0];
r = await req.put(`${BASE}/api/v1/me/profile`, { headers: { "x-csrf-token": t }, data: { level: "secondary", specialization_id: spec.id, target_exam_date: null, daily_goal_size: "standard", leaderboard_opt_in: true } });
console.log("profile", r.status());

await shot("home", "/home");
await shot("exams", "/exams");
await shot("practice", "/exams/practice");
await shot("progress", "/progress");
await shot("rewards", "/rewards");
await shot("profile", "/profile");

// Start a practice exam and capture the examination screen.
t = await csrf();
const exams = await (await req.get(`${BASE}/api/v1/exams?mode=practice`)).json();
if (exams.length) {
  const a = await (await req.post(`${BASE}/api/v1/exams/${exams[0].id}/attempts`, { headers: { "x-csrf-token": t } })).json();
  await shot("exam", `/attempts/${a.id}`, { full: false, wait: 2000 });
  // Answer one item via the UI if possible.
  const choice = page.locator("[role=radio], input[type=radio]").first();
  if (await choice.count()) {
    await choice.click({ force: true }).catch(() => {});
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/exam-answered.png`, fullPage: false });
  }
  for (const item of a.items) {
    t = await csrf();
    await req.put(`${BASE}/api/v1/attempts/${a.id}/items/${item.position}`, { headers: { "x-csrf-token": t }, data: { selected_key: item.choices[0].key, op_id: crypto.randomUUID() } });
  }
  t = await csrf();
  await req.post(`${BASE}/api/v1/attempts/${a.id}/submit`, { headers: { "x-csrf-token": t }, data: { op_id: crypto.randomUUID() } });
  await shot("results", `/attempts/${a.id}/results`);
  await shot("review", `/attempts/${a.id}/review`);
}
for (const p of extra) await shot(p.replace(/[^a-z0-9]+/gi, "_"), p);
await browser.close();
