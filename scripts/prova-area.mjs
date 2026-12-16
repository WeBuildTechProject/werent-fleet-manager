// Prova nel browser dei pacchetti P8–P13 (area cliente, check-in, moduli di richiesta, recensioni, informative) con il
// gestionale finto. Nulla viene pubblicato, dati inventati.
//   1) node scripts/gestionale-finto.mjs
//   2) WERENT_API_URL=http://localhost:8099 WERENT_API_KEY=wr_prova_chiave-finta VITE_BOOKING_ENGINE=werent npx vite dev
//   3) PLAYWRIGHT=<cartella di playwright> node scripts/prova-area.mjs <cartella delle schermate> [lingue] [larghezze]
// Facoltativo, per il riquadro «Bozza» dell'anteprima: un secondo gestionale finto (PORT_FINTO=8098
// SITO_URL=http://localhost:3001) e un secondo sito con ANTEPRIMA=1 SITE_URL=http://localhost:3001
// WERENT_API_URL=http://localhost:8098 sulla porta 3001; poi ANTEPRIMA_URL=http://localhost:3001 (SOLO_ANTEPRIMA=1 salta il resto).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const FINTO = process.env.FINTO_URL ?? "http://localhost:8099";
const out = path.resolve(process.argv[2] ?? "prove-locali/p8");
const LINGUE = (process.argv[3] ?? "it,en,ar").split(",");
const LARGHEZZE = (process.argv[4] ?? "1440,390").split(",").map(Number);
// Indirizzi di documentazione (RFC 5737), non di persone: uno diverso per ogni giro, perché il sito limita le richieste
// per indirizzo (5 ogni 10 minuti) e i giri di prova non devono finire nel limite.
let giro = Math.floor(Math.random() * 200);
let IP_PROVA = "203.0.113.1";
mkdirSync(out, { recursive: true });
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const finto = (body, base = FINTO) => fetch(`${base}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const azzera = (base = FINTO) => fetch(`${base}/__prova/azzera`, { method: "POST" });
const stato = () => fetch(`${FINTO}/__prova/stato`).then((r) => r.json());
const pref = (l) => (l === "it" ? "" : `/${l}`);
const SEDE_CAG = "11111111-1111-4111-8111-111111111111";
const RECENSIONI = {
  summaries: [{ branchId: SEDE_CAG, branchCode: "CAG", branchName: "Cagliari Elmas Aeroporto (prova)", rating: 4.6, reviewCount: 12, source: "Google", readOn: "2026-12-01" }],
  reviews: [
    { id: "r1", branchId: SEDE_CAG, authorName: "Persona P.", stars: 5, date: "2026-11-20", lang: "it", text: "Recensione inventata per la prova del sito.", source: "Google" },
    { id: "r2", branchId: SEDE_CAG, authorName: "Test T.", stars: 4, date: "2026-11-02", lang: "en", text: "Invented review for the site test.", source: "Google" },
  ],
};

const problemi = [];
const esiti = [];
const browser = await chromium.launch();

async function controlla(page, nome) {
  const r = await page.evaluate(() => {
    const nomeAcc = (el) => (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.textContent || el.getAttribute("title") || "").trim();
    const campi = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((el) => {
      if (el.closest("[aria-hidden=true]")) return false;
      return !(el.getAttribute("aria-label") || el.closest("label") || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)));
    });
    const senzaNome = [...document.querySelectorAll("button, a[href]")].filter((el) => !el.closest("[aria-hidden=true]") && !nomeAcc(el));
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    const titoli = [...document.querySelectorAll("main h1, main h2, main h3, main h4")].map((h) => Number(h.tagName[1]));
    const salti = titoli.some((n, i) => i > 0 && n - titoli[i - 1] > 1);
    return {
      dir: document.documentElement.dir,
      h1: document.querySelectorAll("h1").length,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      campi: campi.length,
      senzaNome: senzaNome.map((c) => c.outerHTML.slice(0, 80)),
      doppi: [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))],
      largo: document.documentElement.scrollWidth > window.innerWidth + 1,
      fuori: [...document.querySelectorAll("body *")]
        .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > window.innerWidth + 1 || b.left < -1); })
        .slice(0, 6)
        .map((e) => `${e.tagName}.${e.className?.baseVal ?? e.className} ${Math.round(e.getBoundingClientRect().left)}-${Math.round(e.getBoundingClientRect().right)}`),
      grezzi: /\{[a-z_]+\}|sito\.[a-z_]+\./.test(document.body.innerText),
      salti,
    };
  });
  const p = [];
  if (r.h1 !== 1) p.push(`h1: ${r.h1}`);
  if (r.campi) p.push(`campi senza etichetta: ${r.campi}`);
  if (r.senzaNome.length) p.push(`senza nome: ${r.senzaNome.join(" ; ")}`);
  if (r.doppi.length) p.push(`id doppi: ${r.doppi.join(",")}`);
  if (r.largo) p.push(`scorre in orizzontale (${r.fuori.join("; ")})`);
  if (r.grezzi) p.push("segnaposto o chiavi non tradotte a vista");
  if (r.salti) p.push("salto nell'ordine dei titoli");
  if (p.length) problemi.push(`${nome}: ${p.join(" | ")}`);
  return r;
}

async function foto(page, nome) {
  await page.evaluate(() => window.scrollTo(0, 0)); // la testata fissa non copre la pagina
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, `${nome}.png`), fullPage: true });
}

function atteso(cond, testo) {
  if (!cond) problemi.push(testo);
}

for (const larghezza of process.env.SOLO_ANTEPRIMA ? [] : LARGHEZZE) {
  for (const l of LINGUE) {
    await azzera();
    await finto({ recensioni: RECENSIONI });
    IP_PROVA = `203.0.113.${(giro++ % 250) + 1}`;
    const ctx = await browser.newContext({ viewport: { width: larghezza, height: 900 }, locale: l === "zh" ? "zh-CN" : l, extraHTTPHeaders: { "cf-connecting-ip": IP_PROVA } });
    // Consenso già dato: il banner non copre le pagine nelle schermate (il banner ha la sua prova in prova-aiuto.mjs).
    await ctx.addInitScript(() => localStorage.setItem("werent.consent", JSON.stringify({ analytics: false, marketing: false, at: "2026-12-14T00:00:00Z", v: 1 })));
    const page = await ctx.newPage();
    const errori = [];
    page.on("pageerror", (e) => errori.push(e.message));
    const n = (x) => `${x}-${l}-${larghezza}`;
    const vai = async (p) => {
      const r = await page.goto(SITE + pref(l) + p, { waitUntil: "networkidle", timeout: 120_000 });
      return r;
    };

    const codicePer = (e) => fetch(`${FINTO}/__prova/codice?email=${encodeURIComponent(e)}`).then((x) => x.json());
    const EMAIL = "cliente.prova@example.test";
    const cookieArea = async () => (await ctx.cookies()).find((b) => b.name === "__Host-werent_area");
    // La sessione non deve mai arrivare al browser: si guardano tutte le risposte del sito.
    const perse = [];
    const daLeggere = [];
    page.on("response", (x) => {
      if (!/_serverFn|\/api\/sito\//.test(x.url())) return;
      daLeggere.push(x.text().then((b) => /sessione-finta|"session"/.test(b) && perse.push(x.url()), () => {}));
    });

    // --- Accedi con il codice via email
    let r = await vai("/accedi");
    atteso(r.headers()["x-robots-tag"]?.includes("noindex"), `${n("accedi")}: manca X-Robots-Tag`);
    const c = await controlla(page, n("accedi"));
    atteso(c.robots.includes("noindex"), `${n("accedi")}: manca noindex`);
    if (l === "ar") atteso(c.dir === "rtl", `${n("accedi")}: arabo non rtl`);
    await foto(page, n("p8-accedi"));
    await page.locator(".accedi__modulo button[type=submit]").click();
    atteso(await page.locator("[aria-invalid=true]").count(), `${n("accedi")}: email vuota non segnalata`);
    await page.locator(".accedi__modulo input[type=email]").fill(EMAIL);
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.locator(".campo-codice").waitFor({ timeout: 20_000 });
    await controlla(page, n("accedi-codice"));
    await foto(page, n("p8-accedi-codice"));
    const cod = await codicePer(EMAIL);
    await page.locator(".campo-codice").fill(cod.code === "000000" ? "111111" : "000000");
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.locator(".accedi__modulo .campo__errore").waitFor({ timeout: 20_000 });
    await page.locator(".campo-codice").fill(cod.code);
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.waitForURL(/\/area$/, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    const sess = await cookieArea();
    atteso(sess && sess.httpOnly && sess.secure && sess.sameSite === "Lax", `${n("area")}: cookie di sessione assente o non HttpOnly/Secure/Lax`);
    atteso(!(await page.evaluate(() => document.cookie.includes("werent_area"))), `${n("area")}: sessione leggibile dagli script`);
    await page.getByText("WR-PROVA-900001").first().waitFor({ timeout: 20_000 });
    await controlla(page, n("area"));
    await foto(page, n("p8-area"));

    // --- Prenotazioni: sede, categoria, link a Gestisci e al check-in
    await vai("/area/prenotazioni");
    const gestisci = page.locator('a[href*="/prenotazione/WR-PROVA-900001?t="]').first();
    await gestisci.waitFor({ timeout: 20_000 });
    atteso(await page.getByText(l === "it" ? "Compatte" : "Compact").count(), `${n("prenotazioni")}: categoria non mostrata`);
    await controlla(page, n("area-prenotazioni"));
    await foto(page, n("p8-area-prenotazioni"));
    const hrefGestisci = await gestisci.getAttribute("href");
    const hrefCheckin = await page.locator('a[href*="/checkin/WR-PROVA-900001?t="]').first().getAttribute("href");
    atteso(hrefGestisci?.startsWith(`${pref(l)}/prenotazione/`), `${n("prenotazioni")}: Gestisci fuori dalla lingua (${hrefGestisci})`);

    // --- Profilo: campi bloccati in sola lettura, si cambia la città
    await vai("/area/profilo");
    await page.locator("form.carta").waitFor({ timeout: 20_000 });
    await controlla(page, n("area-profilo"));
    await page.locator('input[id$="-city"]').fill("Olbia");
    await page.locator("form.carta button[type=submit]").click();
    await page.locator("form.carta .avviso-riga").waitFor({ timeout: 20_000 });
    await foto(page, n("p8-area-profilo"));
    atteso((await stato()).profili.some(([e, v]) => e === EMAIL && v.address.city === "Olbia" && v.address.line === "Via Inventata 1"), `${n("profilo")}: modifica non arrivata`);

    // --- Documenti: formato sbagliato, poi JPEG e PDF; fattura in PDF
    const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const PDF = Buffer.from("%PDF-1.4\n%%EOF\n");
    await vai("/area/documenti");
    const carica = page.locator('.doc-slot input[type="file"]');
    await carica.first().waitFor({ state: "attached", timeout: 20_000 });
    atteso((await carica.count()) === 4, `${n("documenti")}: caselle ${await carica.count()} invece di 4`);
    await carica.nth(0).setInputFiles({ name: "finta.jpg", mimeType: "image/jpeg", buffer: Buffer.from("GIF89a prova") });
    await page.locator(".doc-slot .campo__errore").first().waitFor({ timeout: 20_000 });
    await carica.nth(0).setInputFiles({ name: "fronte.jpg", mimeType: "image/jpeg", buffer: JPG });
    await page.locator(".doc-slot").nth(0).locator(".stato").waitFor({ timeout: 20_000 });
    await carica.nth(3).setInputFiles({ name: "retro.pdf", mimeType: "application/pdf", buffer: PDF });
    await page.locator(".doc-slot").nth(3).locator(".stato").waitFor({ timeout: 20_000 });
    atteso((await stato()).caricati.map((x) => x.kind).join() === "patente_fronte,documento_retro", `${n("documenti")}: file arrivati al gestionale sbagliati`);
    const [scaricato] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), page.locator("table .link-bottone").first().click()]);
    atteso(/\.pdf$/.test(scaricato.suggestedFilename()), `${n("documenti")}: PDF della fattura non scaricato`);
    await controlla(page, n("area-documenti"));
    await foto(page, n("p8-area-documenti"));
    // Chiamata da un'altra origine: rifiutata
    const estranea = await ctx.request.post(`${SITE}/api/sito/area/documenti?kind=patente_fronte`, { headers: { origin: "https://altro.example", "content-type": "image/jpeg" }, data: JPG });
    atteso(estranea.status() === 403, `${n("documenti")}: origine estranea accettata (${estranea.status()})`);

    // --- Sicurezza: password scelta, passkey «presto disponibili»
    // Segnalazioni con la funzione spenta o un gestionale prima della 1.0.264: nessun modulo, solo cosa fare e i telefoni.
    await vai("/area/segnalazioni");
    await page.locator(".segnala-urgenza").waitFor({ timeout: 20_000 });
    await controlla(page, n("area-segnalazioni"));
    atteso((await page.locator("main form").count()) === 0, `${n("area-segnalazioni")}: c'è un modulo`);
    await foto(page, n("p8-area-segnalazioni"));
    // Funzione accesa (1.0.264): 112 sopra il modulo, domande dell'urgenza, foto mandate dopo e una che si rimanda.
    await finto({ funzioni: { reports: true, monthlyPrices: true }, fotoGiu: 1 });
    await page.waitForTimeout(1_200);
    await vai("/area/segnalazioni");
    const seg = page.locator(".segnala-modulo");
    await seg.waitFor({ timeout: 20_000 });
    const alto = async (q) => (await page.locator(q).first().boundingBox()).y;
    atteso((await alto(".segnala-urgenza__112")) < (await alto(".segnala-modulo")), `${n("segnalazioni")}: il 112 non è prima del modulo`);
    await seg.locator('button[type="submit"]').click();
    atteso((await seg.locator("[aria-invalid=true]").count()) >= 3 && (await stato()).segnalazioni.length === 0, `${n("segnalazioni")}: modulo vuoto partito`);
    await seg.locator('select[name="noleggio"]').selectOption("WR-PROVA-900001");
    await seg.locator('select[name="tipo"]').selectOption("incidente");
    await seg.locator('input[name="feriti"]').nth(1).check();
    await seg.locator('input[name="guida"]').nth(1).check();
    await seg.locator('textarea[name="testo"]').fill("Testo inventato per la prova del sito.");
    await seg.locator('input[type="file"]').setInputFiles([{ name: "uno.jpg", mimeType: "image/jpeg", buffer: JPG }, { name: "due.pdf", mimeType: "application/pdf", buffer: PDF }]);
    await controlla(page, n("segnalazioni-modulo"));
    await foto(page, n("p8-segnalazioni-modulo"));
    // Oltre l'ottava foto lo dice, con il numero di quelle non aggiunte; tolte le prove restano le due di prima.
    await seg.locator('input[type="file"]').setInputFiles(Array.from({ length: 8 }, (_, i) => ({ name: `in-piu-${i}.jpg`, mimeType: "image/jpeg", buffer: JPG })));
    const troppe = await seg.locator(".segnala-foto .campo__errore").innerText();
    atteso(/8/.test(troppe) && /2/.test(troppe) && (await seg.locator(".segnala-foto li").count()) === 8, `${n("segnalazioni")}: foto in più non dette («${troppe}»)`);
    for (let i = 0; i < 6; i++) await seg.locator(".segnala-foto li button").last().click();
    // Accesso scaduto a metà: niente ricarica, testo e foto restano, 112 in vista; si rientra in un'altra scheda.
    const sessionePrima = (await ctx.cookies()).filter((b) => b.name === "__Host-werent_area");
    await finto({ errori: { "/member/segnalazioni": ["member_auth", 401] } });
    await seg.locator('button[type="submit"]').click();
    await seg.locator('.avviso-riga--errore a[href$="/accedi"][target="_blank"]').waitFor({ timeout: 20_000 });
    atteso(
      (await seg.locator('textarea[name="testo"]').inputValue()).startsWith("Testo inventato") && (await seg.locator(".segnala-foto li").count()) === 2 && (await seg.locator('.avviso-riga--errore a[href="tel:112"]').isVisible()),
      `${n("segnalazioni")}: con l'accesso scaduto si perde qualcosa o manca il 112`,
    );
    await controlla(page, n("segnalazioni-accesso-scaduto"));
    await foto(page, n("p8-segnalazioni-accesso-scaduto"));
    // Anche sul telefono più stretto (o con lo zoom) i telefoni stanno nella pagina.
    const misura = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 800 });
    await controlla(page, n("segnalazioni-accesso-scaduto-320"));
    await foto(page, n("p8-segnalazioni-320"));
    await page.setViewportSize(misura);
    await ctx.addCookies(sessionePrima);
    // La chiave già usata con altri dati (422) si cambia e si rimanda da soli, una volta.
    await finto({ errori: {}, mismatch: 1 });
    await seg.locator('button[type="submit"]').click();
    await page.locator(".segnala-fatta ul").waitFor({ timeout: 20_000 });
    atteso((await page.locator('.segnala-urgente a[href^="tel:"]').count()) >= 4, `${n("segnalazioni")}: urgente senza i telefoni`);
    await foto(page, n("p8-segnalazioni-foto-mancata"));
    await page.locator(".segnala-fatta button.btn--primario").click();
    // L'avviso sparisce appena l'invio riparte: finito è quando «Nuova segnalazione» torna attivo.
    await page.locator(".segnala-fatta button.btn--contorno:not([disabled])").waitFor({ timeout: 20_000 });
    atteso((await page.locator(".segnala-fatta .avviso-riga--errore ul").count()) === 0, `${n("segnalazioni")}: foto rimandata e non passata`);
    const sg = (await stato()).segnalazioni;
    atteso(sg.length === 1 && sg[0].foto === 2 && sg[0].urgent === true && sg[0].vehicleDrivable === false && sg[0].injuries === false, `${n("segnalazioni")}: arrivato ${JSON.stringify(sg.map((x) => [x.foto, x.urgent]))}`);
    await page.locator(".segnala-elenco li").waitFor({ timeout: 20_000 });
    await controlla(page, n("segnalazioni-fatta"));
    await foto(page, n("p8-segnalazioni-fatta"));
    // Rifiutata dal gestionale: il 112 torna accanto all'errore e quello che è scritto resta.
    await page.locator(".segnala-fatta button.btn--contorno").click();
    await finto({ errori: { "/member/segnalazioni": ["too_many_reports", 429] } });
    await seg.locator('select[name="tipo"]').selectOption("altro");
    await seg.locator('textarea[name="testo"]').fill("Seconda prova inventata.");
    await seg.locator('button[type="submit"]').click();
    await seg.locator('.avviso-riga--errore a[href="tel:112"]').waitFor({ timeout: 20_000 });
    atteso((await seg.locator('textarea[name="testo"]').inputValue()) === "Seconda prova inventata.", `${n("segnalazioni")}: testo perso dopo l'errore`);
    // Da un'altra origine le foto non passano.
    const fuori = await ctx.request.post(`${SITE}/api/sito/area/segnalazioni?code=RS-2026-000001`, { headers: { origin: "https://altro.example", "content-type": "image/jpeg" }, data: JPG });
    atteso(fuori.status() === 403, `${n("segnalazioni")}: origine estranea accettata (${fuori.status()})`);
    // Senza accesso e con il gestionale spento 112 e telefoni ci sono lo stesso.
    await ctx.clearCookies({ name: "__Host-werent_area" });
    for (const errori of [{}, { "/config": ["spento", 503], "/member/me": ["spento", 503] }]) {
      await finto({ errori });
      await page.waitForTimeout(1_200);
      await vai("/area/segnalazioni");
      atteso((await page.locator('.segnala-urgenza a[href="tel:112"]').isVisible()) && (await page.locator('.segnala-sedi a[href^="tel:"]').count()) === 3, `${n("segnalazioni")}: 112 o telefoni nascosti (${Object.keys(errori).length ? "gestionale spento" : "senza accesso"})`);
    }
    await ctx.addCookies(sessionePrima);
    await finto({ errori: {} });
    await page.waitForTimeout(1_200);

    // Prenotata altrove: le date si cambiano là, senza telefono della sede.
    const paginaBroker = "/prenotazione/WR-PROVA-900001?t=gettone-di-gestione-area-0001";
    await finto({ cambioBlocco: "broker" });
    await vai(paginaBroker);
    const bloccoBroker = page.locator('section[aria-labelledby="t-cambio"]');
    await bloccoBroker.waitFor({ timeout: 20_000 });
    atteso((await bloccoBroker.locator("a, button").count()) === 0, `${n("cambio")}: prenotazione di un broker con telefono o pulsante`);
    await finto({ cambioBlocco: null });

    // Cambio date (1.0.264): prezzo indicativo, poi la richiesta; la prenotazione resta com'è.
    const paginaCambio = "/prenotazione/WR-PROVA-900001?t=gettone-di-gestione-area-0001";
    await vai(paginaCambio);
    const cambio = page.locator('section[aria-labelledby="t-cambio"]');
    await cambio.getByRole("button").click();
    await cambio.locator('button[type="submit"]').click();
    await cambio.locator(".avviso-riga--errore").waitFor({ timeout: 20_000 }); // date uguali a quelle di adesso
    await cambio.locator('input[name="al"]').fill("2027-03-07");
    await cambio.locator('button[type="submit"]').click();
    await cambio.locator(".righe").waitFor({ timeout: 20_000 });
    await controlla(page, n("cambio-date"));
    await foto(page, n("p8-cambio-date"));
    await cambio.locator('textarea[name="messaggio"]').fill("Messaggio inventato");
    // La richiesta passa ma la prenotazione non si rilegge: il numero si vede lo stesso e la pagina resta.
    await finto({ errori: { "/bookings/WR-PROVA-900001": ["spento", 503] }, mismatch: 1 });
    await cambio.locator(".btn--primario").click();
    await cambio.locator(".avviso-riga[role=status]").waitFor({ timeout: 20_000 });
    await page.waitForTimeout(6_000); // i nuovi tentativi della rilettura finiscono
    atteso(/RS-2026-\d{6}/.test(await cambio.innerText()) && (await page.locator(".riepilogo").count()) === 1, `${n("cambio")}: numero o pagina persi con la rilettura non riuscita`);
    atteso((await cambio.getByRole("button").count()) === 0, `${n("cambio")}: si propone una seconda richiesta`);
    await finto({ errori: {} });
    await vai(paginaCambio);
    await cambio.locator(".avviso-riga[role=status]").waitFor({ timeout: 20_000 });
    atteso(((await cambio.innerText()).match(/2027/g) ?? []).length === 4, `${n("cambio")}: date chieste e date vere non scritte per intero`);
    const cb = (await stato()).cambi;
    atteso(cb.length === 1 && cb[0][1].returnAt === "2027-03-07T09:00:00.000Z" && cb[0][1].message === "Messaggio inventato", `${n("cambio")}: richiesta ${JSON.stringify(cb)}`);
    atteso((await cambio.locator("form").count()) === 0, `${n("cambio")}: modulo ancora aperto con una richiesta in corso`);
    await controlla(page, n("cambio-date-inviato"));
    await foto(page, n("p8-cambio-date-inviato"));

    // Canoni del mensile accesi: sede con listino, poi una senza.
    await vai("/mensile");
    await page.locator(".canoni > li").first().waitFor({ timeout: 20_000 });
    await controlla(page, n("mensile-canoni"));
    await foto(page, n("p8-mensile-canoni"));
    await page.locator(".canoni-scelta select").selectOption({ index: 1 });
    await page.locator(".canoni").waitFor({ state: "detached", timeout: 20_000 });

    // Tutto spento: niente canoni e niente modulo. Gestionale più vecchio: nella prenotazione niente cambio date.
    await finto({ funzioni: { reports: false, monthlyPrices: false } });
    await page.waitForTimeout(1_200);
    await vai("/mensile");
    atteso((await page.locator("#t-canoni").count()) === 0, `${n("mensile")}: canoni con la funzione spenta`);
    await vai("/area/segnalazioni");
    await page.locator(".segnala-urgenza").waitFor({ timeout: 20_000 });
    atteso((await page.locator("main form").count()) === 0, `${n("segnalazioni")}: modulo con la funzione spenta`);
    await finto({ funzioni: null });
    await vai(paginaCambio);
    await page.locator(".riepilogo").waitFor({ timeout: 20_000 });
    atteso((await page.locator("#t-cambio").count()) === 0, `${n("cambio")}: si vede con un gestionale che non ce l'ha`);

    await vai("/area/sicurezza");
    const pw = page.locator('form.carta input[type="password"]');
    await pw.first().waitFor({ timeout: 20_000 });
    atteso(await page.locator("#t-passkey .bollo").count(), `${n("sicurezza")}: passkey senza «presto disponibili»`);
    await pw.nth(0).fill("corta");
    await pw.nth(1).fill("corta");
    await page.locator("form.carta button[type=submit]").click();
    await page.locator("form.carta .campo__errore").waitFor({ timeout: 20_000 });
    await pw.nth(0).fill("frase lunga di prova");
    await pw.nth(1).fill("frase lunga di prova");
    // (gestionale 1.0.261) Account cambiato durante la chiamata: avviso e si riprova, la sessione resta.
    await finto({ accountCambiato: "tieni" });
    const prima = await page.locator("form.carta .campo__errore").innerText();
    await page.locator("form.carta button[type=submit]").click();
    await page.waitForFunction((p) => (document.querySelector("form.carta .campo__errore")?.textContent ?? p) !== p, prima, { timeout: 20_000 });
    atteso(await cookieArea(), `${n("sicurezza")}: account_changed con la sessione buona ha fatto uscire`);
    await page.locator("form.carta button[type=submit]").click();
    await page.locator("form.carta .avviso-riga").waitFor({ timeout: 20_000 });
    await controlla(page, n("area-sicurezza"));
    await foto(page, n("p8-area-sicurezza"));

    // --- Uscita: il cookie se ne va e le pagine dell'area chiedono di entrare
    await page.locator(".area-esci").click();
    await page.waitForURL(/accedi\?uscito=1$/, { timeout: 30_000 });
    atteso(!(await cookieArea()), `${n("esci")}: cookie rimasto`);
    await vai("/area/prenotazioni");
    await page.locator(".avviso-riga").first().waitFor();
    atteso(await page.locator(`a[href$="/accedi"]`).count(), `${n("area senza sessione")}: manca il rimando ad Accedi`);
    await foto(page, n("p8-area-scaduta"));
    const senza = await ctx.request.post(`${SITE}/api/sito/area/documenti?kind=patente_fronte`, { headers: { origin: SITE, "content-type": "image/jpeg" }, data: JPG });
    atteso(senza.status() === 401, `${n("documenti senza sessione")}: risposta ${senza.status()}`);

    // --- Accedi con password (sbagliata e giusta), passkey, password dimenticata
    await vai("/accedi");
    if (await page.locator(".accedi__passkey button").count()) {
      await page.locator(".accedi__passkey button").click();
      await page.locator(".accedi__passkey [role=status], .accedi__passkey [role=alert], .accedi__passkey .avviso-riga").first().waitFor({ timeout: 20_000 });
    } else problemi.push(`${n("accedi")}: manca il bottone delle passkey`);
    await foto(page, n("p8-accedi-passkey"));
    await page.locator(".scelta-modo button").nth(1).click();
    await page.locator(".accedi__modulo input[type=email]").fill(EMAIL);
    await page.locator(".accedi__modulo input[type=password]").fill("sbagliata di prova");
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.locator(".accedi__modulo .campo__errore").waitFor({ timeout: 20_000 });
    await foto(page, n("p8-accedi-password"));
    await page.locator(".accedi__modulo .link-bottone").click();
    await page.locator(".accedi__modulo input[type=email]").fill(EMAIL);
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.locator(".campo-codice").waitFor({ timeout: 20_000 });
    const cod2 = await codicePer(EMAIL);
    atteso(cod2.purpose === "password", `${n("recupero")}: scopo del codice ${cod2.purpose}`);
    await page.locator(".campo-codice").fill(cod2.code);
    const pw2 = page.locator('.accedi__box input[type="password"]');
    await pw2.nth(0).fill("altra frase di prova");
    await pw2.nth(1).fill("altra frase di prova");
    await controlla(page, n("recupero"));
    await foto(page, n("p8-recupero"));
    await page.locator(".accedi__modulo button[type=submit]").first().click();
    await page.waitForURL(/\/area$/, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    await page.locator(".area-esci").click();
    await page.waitForURL(/accedi\?uscito=1$/, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    await page.locator(".scelta-modo button").nth(1).click();
    await page.locator(".accedi__modulo input[type=email]").fill(EMAIL);
    await page.locator(".accedi__modulo input[type=password]").fill("altra frase di prova");
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.waitForURL(/\/area$/, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    await page.locator(".area-esci").click();
    await page.waitForURL(/accedi\?uscito=1$/, { timeout: 30_000 });

    // --- (gestionale 1.0.261) Account cambiato e sessioni chiuse mentre si sceglie la password: si torna all'accesso.
    await page.waitForLoadState("networkidle");
    await page.locator(".scelta-modo button").nth(1).click();
    await page.locator(".accedi__modulo input[type=email]").fill(EMAIL);
    await page.locator(".accedi__modulo input[type=password]").fill("altra frase di prova");
    await finto({ accountCambiato: "tieni" });
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.locator(".accedi__modulo .campo__errore").waitFor({ timeout: 20_000 });
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.waitForURL(/\/area$/, { timeout: 30_000 });
    await vai("/area/sicurezza");
    await pw.nth(2).waitFor({ timeout: 20_000 });
    for (const [i, v] of ["altra frase di prova", "terza frase di prova", "terza frase di prova"].entries()) await pw.nth(i).fill(v);
    await finto({ accountCambiato: "chiudi" });
    await page.locator("form.carta button[type=submit]").click();
    await page.locator('main a[href$="/accedi"]').first().waitFor({ timeout: 20_000 });
    atteso(!(await cookieArea()), `${n("sicurezza")}: sessione chiusa dal gestionale ma cookie rimasto`);

    // --- Registrazione con verifica dell'email
    const NUOVA = `nuova.${l}.${larghezza}@example.test`;
    await vai("/registrati");
    await controlla(page, n("registrati"));
    const reg = page.locator(".accedi__modulo");
    await reg.locator("button[type=submit]").click();
    atteso((await reg.locator("[aria-invalid=true]").count()) >= 4, `${n("registrati")}: campi obbligatori non segnalati`);
    await reg.locator('input[autocomplete="given-name"]').fill("Persona");
    await reg.locator('input[autocomplete="family-name"]').fill("Di Prova");
    await reg.locator("input[type=email]").fill(NUOVA);
    await reg.locator(".consenso input").first().check();
    await foto(page, n("p8-registrati"));
    await reg.locator("button[type=submit]").click();
    await page.locator(".campo-codice").waitFor({ timeout: 20_000 });
    await page.locator(".campo-codice").fill((await codicePer(NUOVA)).code);
    await page.locator(".accedi__modulo button[type=submit]").click();
    await page.waitForTimeout(1500);
    atteso(await cookieArea(), `${n("registrati")}: nessuna sessione dopo la verifica`);
    await controlla(page, n("registrati-fatto"));
    await foto(page, n("p8-registrati-fatto"));
    const lingueCodici = (await stato()).codiciMandati;
    atteso(lingueCodici.length === 3 && lingueCodici.every((x) => x.lang === l), `${n("codici")}: ${JSON.stringify(lingueCodici.map((x) => [x.purpose, x.lang]))}`);

    // --- Vecchio link di accesso (email già mandate)
    await fetch(`${FINTO}/api/public/v1/member/access`, { method: "POST", headers: { authorization: "Bearer wr_prova_chiave-finta", "content-type": "application/json", "cf-connecting-ip": IP_PROVA, "x-werent-visitor": IP_PROVA }, body: JSON.stringify({ email: EMAIL }) });
    const link = await fetch(`${FINTO}/__prova/link-accesso?email=${EMAIL}`).then((x) => x.json());
    await page.goto(link.url.replace(/^https?:\/\/[^/]+/, SITE).replace("/area-riservata", `${pref(l)}/area-riservata`), { waitUntil: "networkidle" });
    atteso(!page.url().includes("accesso="), `${n("area-riservata")}: il codice resta nell'indirizzo`);
    await controlla(page, n("area-riservata"));
    await page.locator(".esito button").click();
    await page.waitForURL(/\/area$/, { timeout: 30_000 });

    // --- Check-in online (P11): dati, documenti, condizioni; gettone tolto dall'indirizzo e ricarica
    await page.goto(SITE + hrefCheckin, { waitUntil: "networkidle" });
    await page.locator("form.checkin-modulo").waitFor({ timeout: 20_000 });
    atteso(!page.url().includes("t="), `${n("checkin")}: il codice resta nell'indirizzo`);
    await page.reload({ waitUntil: "networkidle" });
    const mod = page.locator("form.checkin-modulo");
    await mod.waitFor({ timeout: 20_000 });
    await controlla(page, n("checkin"));
    await mod.locator("button[type=submit]").click();
    atteso((await mod.locator("[aria-invalid=true]").count()) === 10, `${n("checkin")}: obbligatori segnalati ${await mod.locator("[aria-invalid=true]").count()}`);
    await foto(page, n("p11-checkin-dati"));
    const dati = { firstName: "Persona", lastName: "Di Prova", birthDate: "2015-01-01", licenseNumber: "PROVA12345", licenseIssuedBy: "Ufficio di prova", licenseExpiresOn: "2031-01-01", idDocumentNumber: "AA00000", idDocumentExpiresOn: "2031-01-01" };
    for (const [k, v] of Object.entries(dati)) await mod.locator(`input[id$="-${k}"]`).fill(v);
    // (controllo di qualità del 16/12/2026, n. 27) Il paese della patente si sceglie da un elenco; il valore resta «IT».
    await mod.locator('select[id$="-licenseCountry"]').selectOption("IT");
    await mod.locator('select[id$="-idDocumentType"]').selectOption({ index: 1 });
    await mod.locator("button[type=submit]").click();
    await mod.locator(".campo__errore").waitFor({ timeout: 20_000 });
    await mod.locator('input[id$="-birthDate"]').fill("1990-01-01");
    await mod.locator("button[type=submit]").click();
    const docs = page.locator('.checkin-doc-conducente input[type="file"]');
    await docs.first().waitFor({ state: "attached", timeout: 20_000 });
    atteso(!(await page.locator("main").innerText()).includes("PROVA12345"), `${n("checkin")}: numero della patente per intero`);
    // (gestionale 1.0.261) Al posto del conducente c'è un'altra persona: avviso, nome nuovo, foto da ricaricare.
    await finto({ conducenteCambiato: true });
    await docs.nth(0).setInputFiles({ name: "f.jpg", mimeType: "image/jpeg", buffer: JPG });
    await page.locator(".checkin-doc-conducente .campo__errore").waitFor({ timeout: 20_000 });
    await page.locator(".checkin-doc-conducente h3", { hasText: "Altra Persona" }).waitFor({ timeout: 20_000 });
    await foto(page, n("p11-checkin-conducente-cambiato"));
    for (let i = 0; i < 4; i++) {
      await docs.nth(i).setInputFiles({ name: "f.jpg", mimeType: "image/jpeg", buffer: JPG });
      await page.locator(".checkin-doc-conducente .doc-slot").nth(i).locator(".stato").waitFor({ timeout: 20_000 });
    }
    const cond = page.locator('section[aria-labelledby="t-condizioni"]');
    await cond.locator("form").waitFor({ timeout: 20_000 });
    await cond.locator("button[type=submit]").click();
    atteso(await cond.locator(".campo__errore").count(), `${n("checkin")}: accettazione mancante non segnalata`);
    atteso((await cond.innerText()).includes("0.9-prova"), `${n("checkin")}: versione delle condizioni non mostrata`);
    await controlla(page, n("checkin-condizioni"));
    await foto(page, n("p11-checkin-condizioni"));
    const spunte = cond.locator('input[type="checkbox"]');
    await spunte.nth(0).check();
    await spunte.nth(1).check();
    await spunte.last().check();
    await cond.locator('input[autocomplete="name"]').fill("Persona Di Prova");
    await cond.locator("button[type=submit]").click();
    await page.locator(".esito").waitFor({ timeout: 20_000 });
    await controlla(page, n("checkin-fatto"));
    await foto(page, n("p11-checkin-fatto"));
    const firmato = (await stato()).checkin.find(([x]) => x === "WR-PROVA-900001")?.[1];
    atteso(firmato?.firma?.termsVersion === "condizioni_breve@0.9-prova" && firmato.documenti === 4, `${n("checkin")}: accettazione o documenti non arrivati`);
    // Link «Gestisci» dell'area, anteprima (siteTest) e link scaduto
    await page.goto(SITE + hrefGestisci, { waitUntil: "networkidle" });
    atteso(await page.getByText("WR-PROVA-900001").count(), `${n("gestisci")}: prenotazione non aperta dal link dell'area`);
    await finto({ siteTest: true });
    await page.goto(SITE + hrefCheckin, { waitUntil: "networkidle" });
    await page.locator(".area-corpo [role=alert]").waitFor({ timeout: 20_000 });
    await foto(page, n("p11-checkin-anteprima"));
    await finto({ siteTest: false });
    await vai("/checkin/WR-PROVA-900001?t=gettone-sbagliato-0001");
    await page.locator(`.esito a[href$="/gestisci"]`).waitFor({ timeout: 20_000 });
    await Promise.all(daLeggere);
    atteso(!perse.length, `${n("sessione")}: gettone del gestionale nelle risposte al browser: ${[...new Set(perse)].join(", ")}`);

    // --- Recapiti (15/12/2026): numeri di Cagliari/Olbia e Milano Linate in contatti, riquadro aiuto e piè
    await vai("/contatti");
    for (const dove of [".contatto-grande", ".aiuto-box", "footer"]) {
      const testo = dove === ".contatto-grande" ? (await page.locator(dove).allInnerTexts()).join(" ") : await (dove === "footer" ? page.locator(dove) : page.locator(dove)).first().innerText().catch(() => null);
      if (dove === ".aiuto-box" && testo === null) continue;
      atteso(/\+39/.test(testo ?? ""), `${n("recapiti")}: nessun numero in ${dove}`);
    }
    await foto(page, n("p9-contatti"));

    // --- Moduli (P12): aziende con errori e poi buono, contatti con il gestionale giù (dati tenuti), lavoro buono
    await vai("/aziende");
    await page.locator("#t-richiesta").scrollIntoViewIfNeeded();
    await page.locator(".richiesta__modulo button[type=submit]").click();
    atteso((await page.locator(".richiesta__modulo [aria-invalid=true]").count()) >= 5, `${n("aziende")}: campi obbligatori non segnalati`);
    await controlla(page, n("aziende"));
    const campo = (nome) => page.locator(".richiesta__modulo label", { hasText: nome }).first();
    const scrivi = async (i, v) => page.locator(".richiesta__modulo .campo").nth(i).locator("input, select, textarea").first().fill(v);
    const scegli = async (i, v) => page.locator(".richiesta__modulo .campo").nth(i).locator("select").selectOption(v);
    await scrivi(0, "Azienda di prova S.r.l.");
    await scrivi(1, "IT01234567890");
    await scrivi(2, "ABC1234");
    await scrivi(4, "Persona Di Prova");
    await scrivi(5, "persona.prova@example.test");
    await scrivi(6, "+39 000 0000000");
    await scegli(7, SEDE_CAG);
    await scegli(8, "6-10");
    await page.locator(".richiesta__modulo .consenso input").check();
    await foto(page, n("p12-aziende-compilato"));
    await page.locator(".richiesta__modulo button[type=submit]").click();
    await page.locator(".richiesta__codice").waitFor({ timeout: 20_000 });
    atteso((await page.locator(".richiesta__codice").innerText()).includes("RS-2026-"), `${n("aziende")}: numero della richiesta assente`);
    await foto(page, n("p12-aziende-inviata"));
    void campo;

    await finto({ richiesteGiu: true });
    await vai("/contatti");
    await scrivi(0, "Persona Di Prova");
    await scrivi(1, "persona.prova@example.test");
    await page.locator(".richiesta__modulo textarea").fill("Messaggio di prova da non perdere.");
    await page.locator(".richiesta__modulo .consenso input").check();
    await page.locator(".richiesta__modulo button[type=submit]").click();
    await page.locator(".richiesta__modulo .avviso-riga--errore").waitFor({ timeout: 20_000 });
    atteso((await page.locator(".richiesta__modulo textarea").inputValue()) === "Messaggio di prova da non perdere.", `${n("contatti")}: dati persi dopo l'errore`);
    atteso(await page.locator('.richiesta__modulo a[href^="mailto:booking@"]').count(), `${n("contatti")}: manca l'email booking@ nell'errore`);
    await controlla(page, n("contatti"));
    await foto(page, n("p12-contatti-errore"));
    await finto({ richiesteGiu: false });

    await vai("/lavora-con-noi");
    await controlla(page, n("lavora"));
    await vai("/partner");
    await controlla(page, n("partner"));
    await vai("/mensile");
    await controlla(page, n("mensile"));
    await foto(page, n("p12-mensile"));

    // --- Recensioni (P13): con dati in home e sede (testo, senza AggregateRating né Review: linee guida di Google), senza dati nessuna sezione
    await vai("/");
    atteso(await page.locator("#t-recensioni").count(), `${n("home")}: recensioni non mostrate`);
    await page.locator("#t-recensioni").scrollIntoViewIfNeeded();
    await page.locator(".recensioni").screenshot({ path: path.join(out, `${n("p13-home-recensioni")}.png`) });
    await vai("/sedi/cag");
    const ld = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join(" "));
    atteso(await page.locator("#t-recensioni").count(), `${n("sede")}: recensioni non mostrate`);
    atteso(!/AggregateRating|"Review"|reviewCount/.test(ld), `${n("sede")}: dati strutturati delle recensioni presenti`);
    await controlla(page, n("sede"));
    await finto({ recensioni: { summaries: [], reviews: [] } });
    await vai("/");
    atteso(!(await page.locator("#t-recensioni").count()), `${n("home")}: sezione recensioni con liste vuote`);
    await vai("/sedi/olb");
    const ld2 = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join(" "));
    atteso(!ld2.includes("AggregateRating"), `${n("sede")}: AggregateRating senza dati`);

    // --- Informative (P8 punto 1): Consent Mode e gclid/UTM nella cookie policy e nella privacy
    for (const p of ["/cookie-policy", "/privacy-policy"]) {
      await vai(p);
      atteso(await page.locator("#t-misurazione").count(), `${n(p)}: manca la sezione su misurazione e annunci`);
      const testo = await page.locator(".legale-misurazione").innerText();
      atteso(/gclid/.test(testo) && /gbraid/.test(testo) && /wbraid/.test(testo) && /UTM/.test(testo) && /sessionStorage/.test(testo), `${n(p)}: gclid/UTM/sessionStorage non citati`);
      await controlla(page, n(p));
      await foto(page, n(`p8-informativa${p.replace("/", "-")}`));
    }

    // --- Link «a tempo» scaduto (410)
    await finto({ linkScaduto: true });
    await vai("/prenotazione/WR-PROVA-000001?t=codice-di-gestione-finto-0001");
    await page.locator(".esito").waitFor({ timeout: 20_000 });
    atteso(await page.locator(`.esito a[href$="/gestisci"]`).count(), `${n("prenotazione")}: link scaduto senza rimando a Gestisci`);
    await controlla(page, n("prenotazione-scaduta"));
    await finto({ linkScaduto: false });

    // --- Indirizzo del visitatore inoltrato al gestionale
    const s = await stato();
    const chiamate = s.calls.filter((x) => !x.path.startsWith("/api/public/v1/anteprima"));
    const senzaIp = chiamate.filter((x) => x.ip !== IP_PROVA);
    atteso(chiamate.length > 0 && senzaIp.length === 0, `${n("ip")}: ${senzaIp.length} chiamate su ${chiamate.length} senza CF-Connecting-IP (${[...new Set(senzaIp.map((x) => x.path))].join(", ")})`);
    atteso(s.richieste.length === 1 && s.richieste[0].body.lang === l, `${n("richieste")}: richieste arrivate ${s.richieste.length}, lingua ${s.richieste[0]?.body.lang}`);

    if (errori.length) problemi.push(`${n("errori js")}: ${[...new Set(errori)].join(" ; ").slice(0, 300)}`);
    esiti.push(`${l} ${larghezza}: fatto`);
    await ctx.close();
  }
}

// --- Anteprima: riquadro «Bozza» solo dove il testo del gestionale non è approvato (quelli del sito hanno la data del
// 16/12/2026, quindi nelle altre lingue il riquadro non c'è), X-Robots-Tag ovunque
if (process.env.ANTEPRIMA_URL) {
  const A = process.env.ANTEPRIMA_URL;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem("werent.consent", JSON.stringify({ analytics: false, marketing: false, at: "2026-12-14T00:00:00Z", v: 1 })));
  const page = await ctx.newPage();
  await page.goto(`${A}/cookie-policy`, { waitUntil: "networkidle" });
  if (await page.locator("#entra").count()) {
    await page.locator("#entra").click();
    await page.waitForURL(new RegExp(`^${A}`), { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
  }
  for (const p of ["/cookie-policy", "/privacy-policy", "/en/cookie-policy", "/ar/privacy-policy", "/termini-e-condizioni"]) {
    const r = await page.goto(A + p, { waitUntil: "networkidle" });
    atteso(r.headers()["x-robots-tag"]?.includes("noindex"), `anteprima ${p}: manca X-Robots-Tag`);
    const bozza = (await page.locator(".legale-avviso--bozza").allInnerTexts()).join(" ");
    const integrale = !/^\/(en|ar)\//.test(p);
    atteso(integrale ? bozza.length > 0 : bozza === "", `anteprima ${p}: riquadro Bozza ${integrale ? "assente" : "di troppo"}`);
    await page.screenshot({ path: path.join(out, `anteprima${p.replaceAll("/", "-")}.png`), fullPage: false });
  }
  esiti.push("anteprima: fatto");
  await ctx.close();
}

await browser.close();
console.log(esiti.join("\n"));
console.log(problemi.length ? `PROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : "Nessun problema");
process.exit(problemi.length ? 1 : 0);
