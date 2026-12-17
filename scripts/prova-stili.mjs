// (17/12/2026) Le pagine nuove usano un foglio di stile ridotto scritto nella pagina (src/components/stili.tsx). Prova che non manchi
// niente: la stessa pagina con il foglio ridotto e con quello completo deve dare gli stessi stili calcolati in ogni
// elemento (non le schermate: le foto si caricano in momenti diversi). Sito in locale (vite dev).
//   PLAYWRIGHT=<cartella di playwright> node scripts/prova-stili.mjs [lingue]
import path from "node:path";
import { pathToFileURL } from "node:url";
const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const { chromium } = await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href);
const g = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const q = `da=CAG&dal=${g(20)}&oraDal=10:00&al=${g(23)}&oraAl=10:00`;
const PAGINE = ["/", "/furgoni", "/mensile", "/sedi", "/sedi/cag", "/contatti", "/chi-siamo", "/lavora-con-noi", "/aziende", "/partner", "/first", "/app", "/aiuto", "/gestisci", "/accedi", "/registrati", "/accessibilita", "/cookie-policy", "/privacy-policy", "/termini-e-condizioni", "/condizioni-generali", "/area-riservata", `/prenota/auto?${q}`, "/en/non-esiste"];
const stili = () =>
  [...document.querySelectorAll("body, body *")].flatMap((e) =>
    ["", "::before", "::after"].map((x) => {
      const s = getComputedStyle(e, x);
      if (x && s.content === "none") return "";
      return [...s].filter((k) => !k.startsWith("--")).map((k) => s.getPropertyValue(k)).join("|");
    }),
  );
const b = await chromium.launch();
let no = 0;
for (const l of (process.argv[2] ?? "it").split(","))
  for (const w of [390, 1440])
    for (const u of PAGINE) {
      const c = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: "reduce" });
      await c.addInitScript(() => localStorage.setItem("werent.consent", JSON.stringify({ necessary: true, analytics: false, marketing: false, at: "2026-12-16T00:00:00Z", v: 1 })));
      const p = await c.newPage();
      await p.goto(`${SITE}${l === "it" || u.startsWith("/en") ? "" : `/${l}`}${u}`, { waitUntil: "networkidle" });
      const ha = await p.evaluate(() => document.getElementById("stili-sito") !== null && document.querySelector('link[rel="stylesheet"]') === null);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(800);
      const prima = await p.evaluate(stili);
      await p.evaluate(async () => {
        const r = await fetch("/src/styles.css?direct", { headers: { accept: "text/css" } });
        const s = document.createElement("style");
        s.textContent = await r.text();
        document.getElementById("stili-sito")?.replaceWith(s);
        await document.fonts.ready;
      });
      await p.waitForTimeout(400);
      const dopo = await p.evaluate(stili);
      const uguali = prima.length === dopo.length && prima.every((x, i) => x === dopo[i]);
      if (!ha || !uguali) no++;
      console.log(`${ha && uguali ? "ok  " : "NO  "} ${l} ${w} ${u.slice(0, 40)}${ha ? "" : " — senza foglio nella pagina"}`);
      await c.close();
    }
await b.close();
console.log(no ? `${no} pagine diverse` : "Nessuna differenza");
process.exit(no ? 1 : 0);
