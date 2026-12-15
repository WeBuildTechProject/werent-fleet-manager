// Prova nel browser dei prezzi messi nella pagina dal server (15/12/2026) con il gestionale finto: prezzi già nell'HTML,
// nessuna richiesta doppia, gestionale lento o spento, date sbagliate, ricontrollo quando si torna sulla pagina.
// Dati inventati, nulla viene pubblicato. Servono gestionale finto e sito in locale, come per prova-percorso.mjs.
//   PLAYWRIGHT=<cartella di playwright> node scripts/prova-prezzi.mjs [lingue]
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const FINTO = process.env.FINTO_URL ?? "http://localhost:8099";
const LINGUE = (process.argv[2] ?? "it,en,de,es,fr,pt,ru,ar,zh").split(",");
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const CAT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const ricerca = `da=CAG&dal=${giorno(20)}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00`;
const attendi = (ms) => new Promise((f) => setTimeout(f, ms));
const problemi = [];
const verifica = (ok, testo) => {
  if (!ok) problemi.push(testo);
  console.log(`${ok ? "ok" : "NO"}  ${testo}`);
};
let visitatore = 0;
const finto = async (body) => {
  await fetch(`${FINTO}/__prova/azzera`, { method: "POST" });
  if (body) await fetch(`${FINTO}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  await attendi(1_100); // il catalogo nella memoria del sito in locale dura un secondo
};
const chiamate = async (p) => (await (await fetch(`${FINTO}/__prova/stato`)).json()).calls.filter((c) => c.path.endsWith(p));
const browser = await chromium.launch();

/** Pagina nuova di un visitatore nuovo (i limiti contano per indirizzo), con gli errori raccolti. */
async function apri(opzioni = {}) {
  const ip = `10.9.0.${++visitatore}`;
  const ctx = await browser.newContext({ extraHTTPHeaders: { "cf-connecting-ip": ip }, ...opzioni });
  const page = await ctx.newPage();
  const errori = [];
  page.on("pageerror", (e) => errori.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|favicon|gtag|googletag|google-analytics/i.test(m.text()) && errori.push(m.text()));
  return { ctx, page, errori, ip };
}

for (const l of LINGUE) {
  const pref = l === "it" ? "" : `/${l}`;
  await finto();
  // 1. Le auto: prezzo nell'HTML, anche senza codice; una sola ricerca in tutto, con l'indirizzo del visitatore.
  const a = await apri();
  const res = await a.page.goto(`${SITE}${pref}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
  const html = await res.text();
  await attendi(500);
  const cerca = await chiamate("/search");
  verifica(/class="auto__prezzo"/.test(html), `${l} auto: i prezzi sono nella pagina del server`);
  verifica(cerca.length === 1 && cerca[0].ip === a.ip, `${l} auto: una ricerca sola, contata sul visitatore (${cerca.length}, ${cerca[0]?.ip})`);
  verifica((await chiamate("/config")).length === 1, `${l} auto: catalogo chiesto una volta`);
  verifica((res.headers()["cache-control"] ?? "").includes("no-store"), `${l} auto: pagina mai in cache`);
  verifica(a.errori.length === 0, `${l} auto: nessun errore nel browser ${a.errori.join(" ; ").slice(0, 300)}`);
  await a.ctx.close();
  // 2. I passi dopo: totale nell'HTML, un preventivo solo.
  for (const passo of ["protezione", "extra", "dati"]) {
    await finto();
    const b = await apri();
    const r = await b.page.goto(`${SITE}${pref}/prenota/${passo}?${ricerca}&cat=${CAT}`, { waitUntil: "networkidle" });
    const h = await r.text();
    await attendi(500);
    const n = (await chiamate("/quote")).length;
    verifica(/class="barra-basso"/.test(h), `${l} ${passo}: il totale è nella pagina del server`);
    verifica(n === 1, `${l} ${passo}: un preventivo solo (${n})`);
    verifica(b.errori.length === 0, `${l} ${passo}: nessun errore nel browser ${b.errori.join(" ; ").slice(0, 300)}`);
    await b.ctx.close();
  }
}

// 3. Gestionale lento: la pagina esce entro il tempo massimo e i prezzi arrivano dopo, dal browser.
for (const [cosa, ritardo] of [["prezzi lenti", { "/search": 4_000 }], ["catalogo lento", { "/config": 4_000 }]]) {
  await finto({ ritardo });
  const c = await apri();
  const t0 = Date.now();
  const r = await c.page.goto(`${SITE}/prenota/auto?${ricerca}`, { waitUntil: "commit" });
  await r.text();
  const ms = Date.now() - t0;
  verifica(ms < 3_500, `${cosa}: pagina uscita in ${ms} ms`);
  const visto = await c.page.waitForSelector(".auto__prezzo button", { timeout: 15_000 }).then(() => true, () => false);
  verifica(visto, `${cosa}: i prezzi arrivano lo stesso, dal browser`);
  verifica(c.errori.length === 0, `${cosa}: nessun errore nel browser ${c.errori.join(" ; ").slice(0, 300)}`);
  await c.ctx.close();
}
// 4. Gestionale spento e ricerca rifiutata: pagina con il messaggio, mai una pagina rotta.
for (const [cosa, errori] of [["catalogo spento", { "/config": ["spento", 503] }], ["ricerca rifiutata", { "/search": ["too_far", 422] }]]) {
  await finto({ errori });
  const d = await apri();
  const r = await d.page.goto(`${SITE}/prenota/auto?${ricerca}`);
  const visto = await d.page.waitForSelector("main [role=alert]", { timeout: 15_000 }).then(() => true, () => false);
  verifica(r.status() === 200 && visto, `${cosa}: HTTP ${r.status()} con il messaggio`);
  await d.ctx.close();
}
// 5. Indirizzi con date che non esistono o passate: riquadro di ricerca, nessuna richiesta di prezzi.
for (const q of [ricerca.replace(/dal=[^&]+/, "dal=2027-02-31"), ricerca.replace(/dal=[^&]+/, "dal=2020-01-01"), "da=%3Cscript%3E&dal=x", ""]) {
  await finto();
  const e = await apri();
  const r = await e.page.goto(`${SITE}/prenota/auto?${q}`, { waitUntil: "networkidle" });
  const n = (await chiamate("/search")).length;
  verifica(r.status() === 200 && n === 0 && (await e.page.locator("form.ricerca").count()) === 1, `indirizzo «${q.slice(0, 30)}»: riquadro di ricerca, ${n} richieste`);
  await e.ctx.close();
}
// 6. Si torna sulla pagina: entro un minuto niente, dopo un'ora i prezzi si richiedono.
await finto();
const f = await apri();
await f.page.clock.install();
await f.page.goto(`${SITE}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
const torna = async (ms) => {
  await f.page.clock.setSystemTime(Date.now() + ms);
  await f.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange", { bubbles: true })));
  await attendi(1_500);
  return (await chiamate("/search")).length;
};
verifica((await torna(20_000)) === 1, "ritorno dopo 20 secondi: prezzi ancora buoni, nessuna richiesta");
verifica((await torna(3_600_000)) === 2, "ritorno dopo un'ora: i prezzi si ricontrollano");
// Il ricontrollo non riesce: l'elenco resta con l'avviso, la scelta è ferma; «Riprova» rimette tutto a posto.
await fetch(`${FINTO}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ errori: { "/search": ["spento", 503] } }) });
await torna(7_200_000);
const avviso = f.page.locator("main .avviso-riga--errore button");
await avviso.waitFor({ timeout: 15_000 });
const scelte = f.page.locator(".auto__prezzo button");
verifica((await scelte.count()) > 0 && (await f.page.locator(".auto__prezzo button:not([disabled])").count()) === 0, "ricontrollo non riuscito: elenco a vista, scelta ferma");
await fetch(`${FINTO}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ errori: {} }) });
await avviso.click();
await avviso.waitFor({ state: "detached", timeout: 15_000 });
verifica((await f.page.locator(".auto__prezzo button:not([disabled])").count()) > 0, "«Riprova»: si torna a scegliere");
await f.ctx.close();

await browser.close();
console.log(problemi.length ? `\nPROBLEMI (${problemi.length}):\n${problemi.join("\n")}` : "\nNessun problema.");
process.exit(problemi.length ? 1 : 0);
