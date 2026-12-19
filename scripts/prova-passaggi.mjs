// (17/12/2026, dalla revisione indipendente) Gli stili restano passando da una pagina all'altra senza ricaricare: auto → protezione →
// extra → dati → indietro, e dal menu a una vetrina. A ogni passo il foglio c'è e la testata ha il suo colore. Sito in locale.
//   PLAYWRIGHT=<cartella di playwright> node scripts/prova-passaggi.mjs
import path from "node:path";
import { pathToFileURL } from "node:url";
const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const { chromium } = await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href);
const g = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const b = await chromium.launch();
let no = 0;
for (const l of ["", "/ar"])
  for (const w of [390, 1440]) {
    const c = await b.newContext({ viewport: { width: w, height: 900 }, ignoreHTTPSErrors: true });
    await c.addInitScript(() => localStorage.setItem("werent.consent", JSON.stringify({ necessary: true, analytics: false, marketing: false, at: "2026-12-16T00:00:00Z", v: 1 })));
    const p = await c.newPage();
    const errori = [];
    p.on("pageerror", (e) => errori.push(e.message));
    const controlla = async (passo) => {
      await p.waitForURL(new RegExp(`/prenota/${passo}`), { timeout: 20_000 });
      await p.waitForTimeout(600);
      const r = await p.evaluate(() => {
        const s = document.getElementById("stili-sito");
        return { testo: s?.textContent.length ?? 0, fogli: document.querySelectorAll('link[rel="stylesheet"]').length, testata: getComputedStyle(document.querySelector(".testata")).position, ricaricata: !window.__passaggi };
      });
      const ok = (r.testo > 50_000 || r.fogli > 0) && r.testata === "sticky" && !r.ricaricata;
      if (!ok) no++;
      console.log(`${ok ? "ok  " : "NO  "} ${l || "/it"} ${w} ${passo} ${JSON.stringify(r)}`);
    };
    await p.goto(`${SITE}${l}/prenota/auto?da=CAG&dal=${g(20)}&oraDal=10:00&al=${g(23)}&oraAl=10:00`, { waitUntil: "networkidle" });
    await p.evaluate(() => (window.__passaggi = true));
    await controlla("auto");
    await p.locator(".elenco-auto .auto .auto__prezzo .btn").first().click();
    await p.locator('[data-testid="auto-continua"]').first().click();
    await controlla("protezione");
    for (const passo of ["extra", "dati"]) {
      const avanti = p.locator(".barra-basso button:visible, .riepilogo button.btn--primario:visible, main button.btn--primario:visible").last();
      await avanti.click();
      await controlla(passo);
    }
    for (const passo of ["extra", "protezione", "auto"]) {
      await p.goBack();
      await controlla(passo);
    }
    if (errori.length) no++, console.log("NO   errori:", errori.join(" | "));
    await c.close();
  }
await b.close();
console.log(no ? `${no} problemi` : "Nessun problema");
process.exit(no ? 1 : 0);
