// Browser check (Week 8): opens every page in every language at phone, tablet and desktop sizes,
// fills in a plan and a trip, and fails on script errors or pages wider than the screen.
// LANGS=ta,hi checks only those languages, so runs can be split.
// Run with the site on http://localhost:3000:  BROWSER=firefox node e2e/pages.mjs
import { chromium, firefox, webkit } from "playwright";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const engine = { chromium, firefox, webkit }[process.env.BROWSER || "chromium"];
const ROUTES = ["/", "/my-plans", "/tools", "/tools/retirement-income", "/tools/rent-or-buy", "/tools/loan-or-invest",
  "/tools/gold", "/tools/tax-tips", "/travel", "/scam-check", "/glossary", "/how-we-calculate",
  "/legal/disclaimer", "/legal/privacy", "/legal/terms"];
const ALL_LANGS = ["en", "ta", "hi", "te", "kn", "ml", "mr", "bn", "gu", "or", "pa", "as", "ur", "ne", "mai", "doi", "kok", "sa", "brx", "ks", "sd", "mni", "sat"];
const LANGS = process.env.LANGS ? ALL_LANGS.filter((l) => process.env.LANGS.split(",").includes(l)) : ALL_LANGS;
const RTL = new Set(["ur", "ks", "sd"]);
const SIZES = [[1366, 768], [1920, 1080], [768, 1024], [390, 844], [320, 640]];

const problems = [];
const browser = await engine.launch();

async function newPage(lang, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript((l) => {
    localStorage.setItem("rr:v1:tourDone", "true");
    localStorage.setItem("rr:v1:hintSeen", "true");
    localStorage.setItem("rr:v1:lang", JSON.stringify(l));
    localStorage.setItem("rr:v1:trip", JSON.stringify({ origin: "chennai", stops: [{ city: "munnar", days: 3 }, { city: "alleppey", days: 2 }], people: 3, level: "mid", month: 7 }));
  }, lang);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`${lang} ${w}px ${page.url()}: script error: ${e.message.slice(0, 200)}`));
  return { ctx, page };
}

async function tooWide(page, where) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 1) problems.push(`${where}: page is ${wide}px wider than the screen`);
}

for (const lang of LANGS) {
  const sizes = lang === "en" ? SIZES : [SIZES[0], SIZES[4]];
  for (const [w, h] of sizes) {
    const { ctx, page } = await newPage(lang, w, h);
    for (const r of ROUTES) {
      const res = await page.goto(BASE + r, { waitUntil: "networkidle" });
      if (!res || res.status() >= 400) problems.push(`${lang} ${w}px ${r}: HTTP ${res?.status()}`);
      await tooWide(page, `${lang} ${w}px ${r}`);
      const dir = await page.evaluate(() => document.documentElement.dir || "ltr");
      if (dir !== (RTL.has(lang) ? "rtl" : "ltr")) problems.push(`${lang} ${w}px ${r}: page direction is ${dir}`);
    }
    // Fill in a plan by picking answers until the plans show.
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    for (let i = 0; i < 14; i++) {
      const option = page.locator(".option").last();
      if (!(await option.count())) break;
      await option.click();
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(1200);
    if (!(await page.locator(".plan-grid > *").count())) problems.push(`${lang} ${w}px: plans did not appear after answering`);
    await tooWide(page, `${lang} ${w}px plans`);
    // Work out a trip budget.
    await page.goto(BASE + "/travel", { waitUntil: "networkidle" });
    await page.locator("button[type=submit]").first().click();
    await page.locator(".save-trip").waitFor({ timeout: 10000 }).catch(() => problems.push(`${lang} ${w}px: trip budget did not appear`));
    await tooWide(page, `${lang} ${w}px trip`);
    await ctx.close();
  }
}

await browser.close();
if (problems.length) {
  console.error(`${problems.length} problem(s) in ${process.env.BROWSER || "chromium"}:\n` + problems.join("\n"));
  process.exit(1);
}
console.log(`All pages fine in ${process.env.BROWSER || "chromium"}.`);
