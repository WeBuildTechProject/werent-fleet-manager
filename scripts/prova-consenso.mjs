// Prova nel browser, sulla COMPILAZIONE e con il gestionale finto: niente a Google senza consenso (decisione del responsabile
// del 16/12/2026). Il browser apre https://www.werentsrl.com ma risponde il Worker compilato, in questo processo: stessi
// indirizzo, CSP e contesto sicuro del sito vero, nessuna rete. Ogni altra uscita è fermata e contata; al posto del tag di
// Google c'è un finto, che scrive i suoi cookie e manda una richiesta per ogni account configurato.
// In fondo, sullo stesso banco: chi torna dalla pagina di pagamento e ripreme «Prenota» (chiave d'idempotenza).
//   PLAYWRIGHT=<cartella di playwright> node scripts/prova-consenso.mjs .output
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITO = "https://www.werentsrl.com";
// Conversione Ads della compilazione: 0 eventi se spenta, 1 se accesa.
const { CONVERSIONE } = await import(pathToFileURL(path.resolve(import.meta.dirname, "../src/lib/sito/conversione-ads.ts")).href);
const CONVERSIONI = CONVERSIONE ? 1 : 0;
const PORTA = Number(process.env.PORTA_FINTO ?? 8098);
const FINTO = `http://localhost:${PORTA}`;
const cartella = path.resolve(process.argv[2] ?? ".output");
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const finto = spawn(process.execPath, [path.resolve(import.meta.dirname, "gestionale-finto.mjs")], {
  env: { ...process.env, PORT_FINTO: String(PORTA), SITO_URL: SITO, SITE_URL: SITO, WERENT_API_KEY: "wr_prova_chiave-finta" },
  stdio: "ignore",
});
process.on("exit", () => finto.kill());
for (let i = 0; ; i++) {
  if (await fetch(`${FINTO}/__prova/stato`).then(() => true, () => false)) break;
  if (i > 40) throw new Error("il gestionale finto non parte");
  await new Promise((f) => setTimeout(f, 250));
}
Object.assign(process.env, { SITE_URL: SITO, ANTEPRIMA: "0", WERENT_API_URL: FINTO, WERENT_API_KEY: "wr_prova_chiave-finta" });
const worker = (await import(pathToFileURL(path.join(cartella, "server", "index.mjs")).href)).default;
const env = { ASSETS: { fetch: async () => new Response("non trovato", { status: 404 }) } };

const TIPI = { js: "text/javascript", css: "text/css", svg: "image/svg+xml", woff2: "font/woff2", webp: "image/webp", avif: "image/avif", png: "image/png", jpg: "image/jpeg", json: "application/json", ico: "image/x-icon" };
const TAG_FINTO = `(() => {
  const casa = "; path=/; domain=.werentsrl.com";
  const visti = new Set();
  const leggi = (a) => {
    if (a[0] === "config" && !visti.has(a[1])) {
      visti.add(a[1]);
      const ads = String(a[1]).startsWith("AW-");
      document.cookie = (ads ? "_gcl_au=1" : "_ga=1") + casa;
      fetch((ads ? "https://www.googleadservices.com/" : "https://region1.google-analytics.com/") + "?id=" + a[1] + "&dl=" + encodeURIComponent(a[2]?.page_location ?? location.href)).catch(() => {});
    }
  };
  window.dataLayer.forEach(leggi);
  const push = window.dataLayer.push.bind(window.dataLayer);
  window.dataLayer.push = (a) => { const r = push(a); leggi(a); return r; };
})();`;

const problemi = [];
const atteso = (ok, cosa) => {
  console.log(`${ok ? "ok   " : "NO   "} ${cosa}`);
  if (!ok) problemi.push(cosa);
};
// Playwright non intercetta le richieste nate da un rimando: senza questa riga un rimando verso www.werentsrl.com uscirebbe
// davvero in rete, sul sito online. Così il browser conosce solo localhost, qualunque cosa succeda.
const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost"] });
/** Un rimando diventa una pagina che porta là: la richiesta dopo è nuova e passa di nuovo da qui. */
const rispondi = async (route, r) => {
  const dove = r.headers.get("location");
  if (dove && route.request().isNavigationRequest())
    return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(new URL(dove, route.request().url()).href)})</script>` });
  const headers = Object.fromEntries(r.headers);
  delete headers["content-encoding"];
  delete headers["content-length"];
  return route.fulfill({ status: r.status, headers, body: Buffer.from(await r.arrayBuffer()) });
};
let visitatore = 0;

async function nuovaVisita(opzioni = {}) {
  const pagamenti = [];
  const ctx = await browser.newContext({ locale: "it", timezoneId: "Europe/Rome", viewport: { width: 1440, height: 900 } });
  const fuori = [];
  const ip = `10.9.0.${++visitatore}`;
  await ctx.route("**/*", async (route) => {
    const q = route.request();
    const u = new URL(q.url());
    // 204: la pagina di pagamento «non si apre» e il modulo resta com'era, come quando si torna indietro.
    if (u.origin === FINTO && opzioni.fermaPagamento) return (pagamenti.push(u.searchParams.get("h")), route.fulfill({ status: 204 }));
    if (u.origin === FINTO) return rispondi(route, await fetch(q.url(), { method: q.method(), redirect: "manual" }));
    if (u.origin !== SITO) {
      fuori.push(q.url());
      return u.hostname === "www.googletagmanager.com" ? route.fulfill({ contentType: "text/javascript", body: TAG_FINTO }) : route.abort();
    }
    const file = path.join(cartella, "public", decodeURIComponent(u.pathname));
    const est = path.extname(file).slice(1);
    if (est && existsSync(file)) return route.fulfill({ contentType: TIPI[est] ?? "application/octet-stream", body: readFileSync(file) });
    const corpo = q.postDataBuffer();
    const headers = new Headers({ ...q.headers(), "cf-connecting-ip": ip });
    const r = await worker.fetch(new Request(q.url(), { method: q.method(), headers, ...(corpo ? { body: corpo } : {}) }), env, { waitUntil() {}, passThroughOnException() {} });
    return rispondi(route, r);
  });
  const page = await ctx.newPage();
  const errori = [];
  page.on("pageerror", (e) => errori.push(e.message));
  const google = () => fuori.filter((x) => /google|doubleclick/.test(new URL(x).hostname));
  const memorie = () => page.evaluate(() => [...Object.keys(sessionStorage), ...Object.keys(localStorage)].filter((k) => /^werent\.(attribution|utm|conversions)$/.test(k)).sort().join());
  const cookie = async () => (await ctx.cookies()).map((c) => c.name).filter((n) => /^_(ga|gcl)/.test(n)).sort().join();
  const eventi = () => page.evaluate(() => [...(window.dataLayer ?? [])].filter((a) => a[0] === "event").map((a) => a[1]));
  const apri = async (p) => {
    await page.goto(SITO + p, { waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector(".banner-cookie") === null || document.querySelector(".banner-cookie:not(.banner-cookie--prima)") !== null);
    await page.waitForTimeout(400);
  };
  const scegli = async (quale) => {
    if (quale === "necessari" || quale === "tutti") await page.locator(`.banner-cookie [data-scelta="${quale}"]`).click();
    else {
      if (await page.locator('.banner-cookie [data-scelta="altro"]').count()) await page.locator('.banner-cookie [data-scelta="altro"]').click();
      const c = page.locator(".banner-cookie__scelte input:not([disabled])");
      await c.nth(0).setChecked(quale === "statistiche");
      await c.nth(1).setChecked(quale === "pubblicita");
      await page.locator(".banner-cookie__azioni .btn--contorno").click();
    }
    await page.waitForTimeout(900);
  };
  return { ctx, page, pagamenti, fuori, google, memorie, cookie, eventi, apri, scegli, errori };
}

const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const ricerca = `da=CAG&dal=${giorno(20)}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00&cat=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
const annuncio = "gclid=G1&gbraid=B1&wbraid=W1&utm_source=google&utm_medium=cpc&utm_campaign=prova";
async function compila(page) {
  await page.fill("input[autocomplete=given-name]", "Ada");
  await page.fill("input[autocomplete=family-name]", "Prova");
  await page.fill("input[autocomplete=email]", "ada.prova@example.test");
  await page.fill("input[autocomplete=tel]", "+39 000 000 0000");
  await page.fill("input[autocomplete=bday]", "1990-05-05");
  await page.locator(".consenso input").nth(0).check();
  await page.locator(".consenso input").nth(1).check();
  await page.waitForTimeout(600);
}
async function prenota(v) {
  const { page } = v;
  await compila(page);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/stripe-finto/, { timeout: 30_000 });
  await page.click("#paga");
  await page.waitForSelector("[data-testid=booking-code]", { timeout: 30_000 });
  const stato = await (await fetch(`${FINTO}/__prova/stato`)).json();
  return stato.bookings.at(-1).body;
}

// 1. Nessuna scelta, poi rifiuto: percorso intero fino alla conferma, niente a Google e niente provenienza.
for (const scelta of [null, "necessari"]) {
  const nome = scelta ? "rifiuto" : "nessuna scelta";
  const v = await nuovaVisita();
  await v.apri(`/?${annuncio}`);
  if (scelta) await v.scegli(scelta);
  await v.page.evaluate(() => document.querySelector('a[href^="tel:"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
  await v.apri(`/prenota/dati?${ricerca}&${annuncio}`);
  const corpo = await prenota(v);
  await v.page.waitForTimeout(500);
  atteso(v.google().length === 0, `${nome}: nessuna richiesta a Google fino alla conferma (${v.google().length})`);
  atteso(v.fuori.length === 0, `${nome}: nessun'altra uscita (${[...new Set(v.fuori.map((x) => new URL(x).hostname))].join(", ") || "nessuna"})`);
  atteso((await v.memorie()) === "" && (await v.cookie()) === "", `${nome}: nessuna memoria e nessun cookie`);
  atteso(!/G1|B1|W1|google|utm/i.test(JSON.stringify(corpo)), `${nome}: al gestionale nessuna provenienza`);

  // 2. Accetta sulla conferma: purchase una volta sola, anche ricaricando. La conversione Ads è spenta finché ID ed etichetta
  // non sono in src/lib/sito/conversione-ads.ts: con quella accesa parte una volta anche lei (prove in tracking.test.ts).
  if (!scelta) {
    await v.scegli("tutti");
    const e = await v.eventi();
    atteso(e.filter((x) => x === "purchase").length === 1 && e.filter((x) => x === "conversion").length === CONVERSIONI, `accettando sulla conferma: purchase una volta, conversione Ads ${CONVERSIONI} (${e.join()})`);
    await v.apri(new URL(v.page.url()).pathname + new URL(v.page.url()).search);
    await v.page.waitForSelector("[data-testid=booking-code]");
    await v.page.waitForTimeout(500);
    atteso(!(await v.eventi()).some((x) => x === "purchase" || x === "conversion"), "ricaricando la conferma non ripartono");
    const dl = v.google().filter((x) => !x.includes("googletagmanager")).map((x) => new URL(x).searchParams.get("dl"));
    atteso(dl.length > 0 && dl.every((x) => !/[?&](h|t)=/.test(x)), "i codici personali del link non vanno a Google");
  }
  atteso(v.errori.length === 0, `${nome}: nessun errore nella pagina (${v.errori.join(" | ")})`);
  await v.ctx.close();
}

// 3. Sole statistiche: Ads mai; i codici degli annunci non escono.
{
  const v = await nuovaVisita();
  await v.apri(`/?${annuncio}`);
  await v.scegli("statistiche");
  const g = v.google();
  atteso(g.some((x) => x.includes("G-THX7GBFP8E")) && !g.some((x) => /AW-|googleadservices|doubleclick/.test(x)), `sole statistiche: solo Analytics (${g.length} richieste)`);
  atteso(!g.some((x) => /gclid|gbraid|wbraid/.test(decodeURIComponent(x))), "sole statistiche: nessun codice di annuncio a Google");
  atteso((await v.memorie()) === "" && (await v.cookie()) === "_ga", `sole statistiche: nessuna provenienza, solo _ga (${await v.memorie()} ${await v.cookie()})`);
  await v.ctx.close();
}

// 4. Accetta a metà percorso, poi prenota: la provenienza va al gestionale; la revoca pulisce tutto.
{
  const v = await nuovaVisita();
  await v.apri(`/?${annuncio}`);
  atteso(v.google().length === 0, "metà percorso: prima della scelta niente a Google");
  await v.scegli("tutti");
  atteso((await v.memorie()) === "werent.attribution,werent.utm", "metà percorso: provenienza salvata dopo il sì");
  atteso((await v.cookie()) === "_ga,_gcl_au", `metà percorso: cookie dei due account (${await v.cookie()})`);
  await v.apri(`/prenota/dati?${ricerca}`);
  const corpo = await prenota(v);
  atteso(["G1", "B1", "W1"].join() === [corpo.gclid, corpo.gbraid, corpo.wbraid].join() && corpo.utmSource === "google" && corpo.utmCampaign === "prova", "metà percorso: gclid, gbraid, wbraid e UTM al gestionale");
  await v.page.waitForTimeout(500);
  const e = await v.eventi();
  atteso(e.filter((x) => x === "purchase").length === 1 && e.filter((x) => x === "conversion").length === CONVERSIONI, "metà percorso: purchase una volta, conversione Ads come configurata");

  await v.page.locator(".piede__preferenze").click();
  const prima = v.google().length;
  await v.scegli("necessari");
  await v.page.waitForLoadState("load");
  await v.page.waitForTimeout(1_200);
  atteso(v.google().length === prima, `revoca: nessuna richiesta a Google dopo (${v.google().length - prima})`);
  atteso((await v.memorie()) === "" && (await v.cookie()) === "", `revoca: memorie e cookie cancellati (${await v.memorie()} ${await v.cookie()})`);
  await v.apri("/furgoni");
  atteso(v.google().length === prima, "revoca: niente nemmeno nelle pagine dopo");
  atteso(v.errori.length === 0, `metà percorso: nessun errore nella pagina (${v.errori.join(" | ")})`);
  await v.ctx.close();
}
// 4b. Arriva da un annuncio, cerca senza aver scelto (navigazione interna, senza ricarica) e accetta dopo: la provenienza c'è.
{
  const v = await nuovaVisita();
  await v.apri(`/?${annuncio}`);
  await v.page.evaluate(() => (window.__stessaPagina = true));
  await v.page.selectOption(".ricerca select[name=da]", "CAG");
  await v.page.fill(".ricerca input[name=dal]", giorno(20));
  await v.page.fill(".ricerca input[name=al]", giorno(23));
  await v.page.click(".ricerca__invia");
  await v.page.waitForSelector(".auto__prezzo button");
  atteso((await v.page.evaluate(() => window.__stessaPagina === true)) && !v.page.url().includes("gclid"), "navigazione interna: pagina non ricaricata, indirizzo senza gclid");
  atteso((await v.memorie()) === "" && v.google().length === 0, "navigazione interna: prima della scelta nessuna memoria e niente a Google");
  await v.page.locator(".auto__prezzo button").first().click();
  await v.page.locator('[data-testid="auto-continua"]').first().click();
  await v.page.waitForURL(/\/prenota\/protezione/);
  await v.scegli("pubblicita");
  const salvata = await v.page.evaluate(() => sessionStorage.getItem("werent.attribution") ?? "");
  atteso(/G1/.test(salvata) && /B1/.test(salvata) && /W1/.test(salvata) && /prova/.test(salvata), "navigazione interna: accettando due passi dopo la provenienza si salva");
  atteso((await v.cookie()) === "_gcl_au" && !v.google().some((q) => q.includes("G-THX7GBFP8E")), `sola pubblicità: solo Ads (${await v.cookie()})`);
  await v.ctx.close();
}

// Chi supera l'età massima durante il noleggio lo sa prima di pagare (decisione del responsabile del 16/12/2026: 86 anni
// compiuti sì, 87 no). Il limite è quello di /config, scritto sotto il campo: nel gestionale finto è diverso da 86.
{
  const v = await nuovaVisita({ fermaPagamento: true });
  const quante = async () => (await (await fetch(`${FINTO}/__prova/stato`)).json()).bookings.length;
  const inizio = await quante();
  await v.apri(`/prenota/dati?${ricerca}`);
  await v.scegli("necessari");
  await compila(v.page);
  // Ritiro tra 20 giorni, riconsegna tra 23.
  const nato = (g, anni) => `${Number(giorno(g).slice(0, 4)) - anni}${giorno(g).slice(4)}`;
  const avviso = v.page.locator('[id$="-nascita-aiuto"]');
  const oltre = Math.max(...(await avviso.innerText()).match(/\d+/g).map(Number)) + 1;
  await v.page.locator('input[id$="-nascita"]').fill(nato(22, oltre));
  const testo = await avviso.innerText();
  await v.page.locator("form button[type=submit]").click();
  await v.page.waitForTimeout(800);
  atteso(testo.includes(String(oltre)) && /campo__errore/.test((await avviso.getAttribute("class")) ?? "") && (await quante()) === inizio && v.pagamenti.length === 0, `${oltre} anni durante il noleggio: avviso prima del pagamento, nessuna prenotazione (${testo})`);
  await v.page.locator('input[id$="-nascita"]').fill(nato(24, oltre));
  atteso(!/campo__errore/.test((await avviso.getAttribute("class")) ?? ""), `${oltre} anni il giorno dopo la riconsegna: nessun avviso`);
  await v.ctx.close();
}

// 5. Ritorno dalla pagina di pagamento: stessa chiave finché il blocco vale, nuova dopo l'annullo, esito se ha già pagato.
{
  const v = await nuovaVisita({ fermaPagamento: true });
  const prenotazioni = async () => (await (await fetch(`${FINTO}/__prova/stato`)).json()).bookings;
  const inizio = (await prenotazioni()).length;
  await v.apri(`/prenota/dati?${ricerca}`);
  await v.scegli("necessari");
  await compila(v.page);
  const premi = async () => {
    const n = v.pagamenti.length;
    await v.page.locator("form button[type=submit]").click();
    for (let i = 0; i < 40 && v.pagamenti.length === n && !v.page.url().includes("/prenotazione/esito"); i++) await v.page.waitForTimeout(200);
    await v.page.waitForTimeout(300);
  };
  const torna = () => v.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await premi();
  await torna();
  await premi();
  atteso((await prenotazioni()).length === inizio + 1 && v.pagamenti.length === 2 && v.pagamenti[0] === v.pagamenti[1], "ritorno con il blocco valido: stessa pagina di pagamento, nessun secondo blocco");
  await fetch(`${FINTO}/__prova/annulla-blocco?h=${v.pagamenti[0]}`, { method: "POST" });
  await torna();
  await premi();
  const b = await prenotazioni();
  atteso(b.length === inizio + 2 && b.at(-1).idempotencyKey !== b.at(-2).idempotencyKey && v.pagamenti.at(-1) !== v.pagamenti[0], "ritorno dopo l'annullo: chiave nuova e pagina di pagamento nuova");
  await fetch(`${FINTO}/stripe-finto?h=${v.pagamenti.at(-1)}&fai=paga`, { redirect: "manual" });
  await torna();
  await premi();
  await v.page.waitForSelector("[data-testid=booking-code]", { timeout: 15_000 }).catch(() => {});
  atteso(v.page.url().includes("/prenotazione/esito") && (await prenotazioni()).length === inizio + 2, "ritorno dopo il pagamento: esito, nessuna seconda prenotazione");
  atteso(v.errori.length === 0, `ritorno: nessun errore nella pagina (${v.errori.join(" | ")})`);
  await v.ctx.close();
}
// 6. Una sola auto libera: il blocco di chi torna da Stripe la occupa, ma lui deve poter riprendere (revisione del 16/12/2026).
{
  const finto = (p, corpo) => fetch(`${FINTO}${p}`, { method: "POST", ...(corpo ? { body: JSON.stringify(corpo), headers: { "content-type": "application/json" } } : {}) });
  const leggi = async () => (await fetch(`${FINTO}/__prova/stato`)).json();
  await finto("/__prova/azzera");
  await finto("/__prova/config", { ultimaAuto: true });
  const v = await nuovaVisita({ fermaPagamento: true });
  await v.apri(`/prenota/dati?${ricerca}`);
  await v.scegli("necessari");
  await compila(v.page);
  const bottone = v.page.locator("form button[type=submit]");
  const premi = async () => {
    const n = v.pagamenti.length;
    await bottone.click({ timeout: 5_000 }).catch(() => {});
    for (let i = 0; i < 40 && v.pagamenti.length === n && !v.page.url().includes("/prenotazione/esito"); i++) await v.page.waitForTimeout(200);
    await v.page.waitForTimeout(300);
  };
  const torna = () => v.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  const esaurita = /esaurit|non (è )?(più )?disponibil/i;
  await premi();
  // Il preventivo si richiede solo se ha più di 30 secondi: è il caso di chi è rimasto un po' sulla pagina di Stripe.
  await v.page.waitForTimeout(31_000);
  const prima = (await leggi()).calls.filter((c) => c.path.endsWith("/quote")).length;
  await torna();
  await v.page.waitForTimeout(1_500);
  const richiesti = (await leggi()).calls.filter((c) => c.path.endsWith("/quote")).length - prima;
  const testo = await v.page.locator("main").innerText();
  atteso(richiesti > 0 && (await bottone.isEnabled()) && !esaurita.test(testo), `ultima auto: preventivo richiesto (${richiesti}), bottone acceso, nessun «non disponibile»`);

  const altro = await nuovaVisita({ fermaPagamento: true });
  await altro.apri(`/prenota/dati?${ricerca}`);
  await altro.page.waitForTimeout(1_500);
  atteso((await altro.page.locator("form button[type=submit]").isDisabled()) && esaurita.test(await altro.page.locator("main").innerText()), "ultima auto: per un altro visitatore non è disponibile");
  await altro.ctx.close();

  await premi();
  atteso((await leggi()).bookings.length === 1 && v.pagamenti.length === 2 && v.pagamenti[0] === v.pagamenti[1], "ultima auto: ripreme e ritrova la stessa pagina di pagamento");
  await finto("/__prova/config", { errori: { "/bookings": ["unreachable", 503] } });
  await torna();
  await premi();
  const caduta = v.pagamenti.length === 2 && (await v.page.locator('form [id$="-errore"]').count()) === 1;
  await finto("/__prova/config", { errori: {} });
  await premi();
  atteso(caduta && (await leggi()).bookings.length === 1 && v.pagamenti.length === 3 && v.pagamenti[2] === v.pagamenti[0], "errore mentre riprende: resta lo stesso blocco, stessa pagina di pagamento");
  await torna();
  await v.page.locator('[id$="-phone"]').fill("+39 000 0009999");
  await premi();
  atteso((await leggi()).bookings.length === 2 && v.pagamenti.length === 4 && v.pagamenti[3] !== v.pagamenti[2], "ultima auto, dati cambiati: il blocco di prima si libera e ne nasce uno nuovo");
  await finto(`/__prova/scade-blocco?h=${v.pagamenti.at(-1)}`);
  await torna();
  await premi();
  atteso((await leggi()).bookings.length === 3 && v.pagamenti.length === 5 && v.pagamenti[4] !== v.pagamenti[3], "blocco scaduto ma non ancora chiuso: si chiude e ne nasce uno nuovo");
  await finto(`/__prova/scade-blocco?h=${v.pagamenti.at(-1)}`);
  await finto("/__prova/config", { chiusuraIncerta: true });
  await torna();
  await premi();
  atteso(v.page.url().includes("/prenotazione/esito") && (await leggi()).bookings.length === 3, "scaduto e Stripe non sicuro: esito, nessuna seconda prenotazione");
  atteso(v.errori.length === 0, `ultima auto: nessun errore nella pagina (${v.errori.join(" | ")})`);
  await v.ctx.close();
  await finto("/__prova/azzera");
}
// 7. Prenotazioni online spente: il cliente lo sa già dalla scelta dell'auto, una volta sola per passo, e vede i prezzi.
{
  const finto = (corpo) => fetch(`${FINTO}/__prova/config`, { method: "POST", body: JSON.stringify(corpo), headers: { "content-type": "application/json" } });
  const SPENTE = /prenotazione online non è ancora attiva/g;
  for (const online of [false, true]) {
    await finto({ online });
    // Il Worker tiene /config in memoria per 60 secondi (CONFIG_MS in werent-booking.functions.ts): si aspetta che scada,
    // altrimenti la pagina mostra ancora lo stato di prima (prova del 16/12/2026).
    await new Promise((r) => setTimeout(r, 61_000));
    const v = await nuovaVisita({ fermaPagamento: true });
    for (const passo of ["auto", "extra", "dati"]) {
      await v.apri(`/prenota/${passo}?${ricerca}`);
      const n = ((await v.page.locator("main").innerText()).match(SPENTE) ?? []).length;
      atteso(n === (online ? 0 : 1), `prenotazioni ${online ? "accese" : "spente"}, passo ${passo}: ${n} avvisi`);
    }
    await v.ctx.close();
  }
}
await browser.close();
console.log(problemi.length ? `NON RIUSCITA: ${problemi.length} problemi.` : "PROVA DEL CONSENSO RIUSCITA.");
process.exit(problemi.length ? 1 : 0);
