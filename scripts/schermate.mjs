// Schermate locali del sito per i confronti prima/dopo (family feeling, audit). Nulla viene pubblicato.
//   PLAYWRIGHT=<cartella di playwright> node scripts/schermate.mjs prove-locali/prima
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const out = path.resolve(process.argv[2] ?? "prove-locali/schermate");
mkdirSync(out, { recursive: true });
const { chromium } = process.env.PLAYWRIGHT ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href) : await import("playwright");
const PAGES = [
  ["home", "/"],
  ["flotta", "/flotta"],
  ["noleggio-auto", "/noleggio-auto"],
  ["noleggio-van", "/noleggio-van"],
  ["veicoli-commerciali", "/veicoli-commerciali"],
  ["business", "/business"],
  ["dove-siamo", "/dove-siamo"],
  ["contatti", "/contatti"],
  ["prenota", "/prenota"],
  ["privacy-policy", "/privacy-policy"],
];
const browser = await chromium.launch();
const report = [];
for (const [label, vp] of [["computer", { width: 1280, height: 900 }], ["telefono", { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, locale: "it-IT", timezoneId: "Europe/Rome", ...(label === "telefono" ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [name, url] of PAGES) {
    const res = await page.goto(SITE + url, { waitUntil: "networkidle", timeout: 90_000 }).catch((e) => ({ status: () => `errore: ${e.message}` }));
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, `${label}-${name}.png`), fullPage: true, style: "main > .sezione { content-visibility: visible !important }" });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    report.push(`${label} ${name}: HTTP ${res.status()}${wide ? " · SCORRE IN ORIZZONTALE" : ""}${errors.length ? ` · errori: ${errors.splice(0).join(" | ")}` : ""}`);
  }
  await ctx.close();
}
await browser.close();
console.log(report.join("\n"));
