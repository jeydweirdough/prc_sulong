// Dev-only: tiles screenshots into one contact sheet (top 900px of each at 310px wide).
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve(process.argv[2]);
const out = process.argv[3];
const names = process.argv.slice(4);
const files = names.length ? names.map((n) => n + ".png") : fs.readdirSync(dir).filter((f) => f.endsWith(".png"));
const cells = files
  .filter((f) => fs.existsSync(path.join(dir, f)))
  .map((f) => `<figure><div class="clip"><img src="data:image/png;base64,${fs.readFileSync(path.join(dir, f)).toString("base64")}"></div><figcaption>${f}</figcaption></figure>`)
  .join("");
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.setContent(
  `<style>body{margin:0;display:flex;flex-wrap:wrap;gap:8px;padding:8px;background:#888;font:14px sans-serif}figure{margin:0;width:310px}.clip{height:900px;overflow:hidden;background:#fff}img{width:310px}</style>${cells}`,
);
await p.waitForTimeout(800);
await p.screenshot({ path: out, fullPage: true });
await b.close();
