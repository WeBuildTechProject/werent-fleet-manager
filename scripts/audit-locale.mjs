// Controlli automatici LOCALI per AUDIT-SITO.md: accessibilità di base, SEO tecnica, pesi e intestazioni di sicurezza.
//   PLAYWRIGHT=<cartella di playwright> node scripts/audit-locale.mjs
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const { chromium } = process.env.PLAYWRIGHT ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href) : await import("playwright");
const PAGES = ["/", "/flotta", "/noleggio-auto", "/noleggio-van", "/noleggio-veicoli-commerciali", "/veicoli-commerciali", "/business", "/dove-siamo", "/contatti", "/prenota", "/privacy-policy", "/cookie-policy", "/condizioni-generali", "/termini-e-condizioni", "/pagina-che-non-esiste"];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "it-IT" });
const out = [];
for (const url of PAGES) {
  const page = await ctx.newPage();
  const reqs = [];
  page.on("response", (r) => reqs.push({ url: r.url(), status: r.status(), type: r.request().resourceType(), size: Number(r.headers()["content-length"] ?? 0) }));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 160)}`); });
  const res = await page.goto(SITE + url, { waitUntil: "networkidle", timeout: 90_000 });
  const headers = res.headers();
  const d = await page.evaluate(() => {
    const q = (s) => [...document.querySelectorAll(s)];
    const name = (el) => (el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || "").trim();
    const labelled = (el) => Boolean(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest("label"));
    const ids = q("[id]").map((e) => e.id);
    return {
      lang: document.documentElement.lang,
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content ?? null,
      canonical: document.querySelector('link[rel="canonical"]')?.href ?? null,
      robots: document.querySelector('meta[name="robots"]')?.content ?? null,
      h1: q("h1").length,
      headings: q("h1,h2,h3,h4").map((h) => Number(h.tagName[1])),
      imgNoAlt: q("img:not([alt])").length,
      imgNoSize: q("img:not([width]):not([height])").length,
      imgNotLazy: q("img:not([loading])").length,
      imgs: q("img").length,
      linkNoName: q("a").filter((a) => !name(a) && !a.querySelector("img[alt]:not([alt=''])")).length,
      buttonNoName: q("button").filter((b) => !name(b)).length,
      inputNoLabel: q("input:not([type=hidden]),select,textarea").filter((i) => !labelled(i) && i.getAttribute("aria-hidden") !== "true" && !i.closest("[aria-hidden=true]")).map((i) => i.name || i.id || i.type).slice(0, 8),
      dupIds: [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))].slice(0, 8),
      blankNoRel: q('a[target="_blank"]').filter((a) => !/noopener|noreferrer/.test(a.rel)).length,
      jsonLd: q('script[type="application/ld+json"]').length,
      smallTargets: q("a,button").filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 24 || r.width < 24); }).length,
      iframes: q("iframe").map((f) => ({ title: f.title || null, src: (f.src || "").slice(0, 60) })),
    };
  });
  const jumps = d.headings.filter((h, i) => i > 0 && h - d.headings[i - 1] > 1).length;
  const bytes = (t) => reqs.filter((r) => r.type === t).reduce((a, r) => a + r.size, 0);
  out.push({ url, status: res.status(), ...d, headings: undefined, headingJumps: jumps, errors: errors.slice(0, 4), requests: reqs.length, external: [...new Set(reqs.map((r) => new URL(r.url).host).filter((h) => !h.startsWith("localhost")))], kbScript: Math.round(bytes("script") / 1024), kbImage: Math.round(bytes("image") / 1024), kbFont: Math.round(bytes("font") / 1024), failed: reqs.filter((r) => r.status >= 400).map((r) => `${r.status} ${r.url.slice(0, 90)}`).slice(0, 5), security: url === "/" ? Object.fromEntries(["content-security-policy", "strict-transport-security", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"].map((h) => [h, headers[h] ?? null])) : undefined });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
