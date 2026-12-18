// Prova del sito contro il gestionale VERO in locale (16/12/2026): il gestionale finto risponde come ce lo aspettiamo noi,
// quello vero come è. Avvia da solo il gestionale (scripts/gestionale-vero.mts, database di prova creato e buttato) e due
// siti, con la chiave vera e con quella di prova; alla fine chiude tutto. Dati inventati, niente esce dal PC.
//   node scripts/prova-gestionale-vero.mjs [lingue] [larghezze] [cartella delle schermate]
//   node scripts/prova-gestionale-vero.mjs it,de,ar 1440,390
// Copre ricerca, prenotazione, cambio date, annullo, area cliente, segnalazioni, check-in, canoni mensili e moduli.
// Servono PostgreSQL locale acceso e ..\werent-management-system con i pacchetti installati (o GESTIONALE=<cartella>).
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { connect } from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

const GEST = path.resolve(process.env.GESTIONALE ?? "../werent-management-system");
const LINGUE = (process.argv[2] ?? "it,de,ar").split(",");
const LARGHEZZE = (process.argv[3] ?? "1440,390").split(",").map(Number);
const FOTO = path.resolve(process.argv[4] ?? "prove-locali/gestionale-vero");
const STATO = path.resolve("prove-locali/gestionale-vero.json");
const VERO = { porta: 3097, url: "http://localhost:3097" };
const PROVA = { porta: 3096, url: "http://localhost:3096" };
const PORTE = [8097, 8098, VERO.porta, PROVA.porta];
mkdirSync(FOTO, { recursive: true });

const problemi = [];
const atteso = (cond, testo) => {
  if (!cond) problemi.push(testo);
};
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function aspetta(cosa, fn, ms = 120_000) {
  for (const fine = Date.now() + ms; Date.now() < fine; await pausa(500)) {
    const r = await Promise.resolve()
      .then(fn)
      .catch(() => null);
    if (r) return r;
  }
  throw new Error(`${cosa}: non risponde`);
}

/* ------------------------------------------------ avvio (solo processi nostri, chiusi alla fine) */
/** Qualcuno ascolta già su questa porta? Si guarda sia IPv4 sia IPv6: vite può usare solo uno dei due. */
const occupata = async (porta) => {
  const apre = (host) =>
    new Promise((ok) => {
      const c = connect({ port: porta, host, timeout: 1_000 });
      const fine = (r) => (c.destroy(), ok(r));
      c.once("connect", () => fine(true)).once("error", () => fine(false)).once("timeout", () => fine(false));
    });
  return (await Promise.all(["127.0.0.1", "::1"].map(apre))).some(Boolean);
};
const figli = [];
let finito = false;
let cade;
// Un processo nostro che si chiude da solo ferma tutto: senza, la prova parlerebbe con chi ha preso la porta, o aspetterebbe invano.
const caduta = new Promise((_, no) => (cade = no));
caduta.catch(() => null);
const avvia = (nome, argomenti, env) => {
  const p = spawn(process.execPath, argomenti, { env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "inherit"] });
  p.once("error", (e) => cade(new Error(`${nome}: non parte (${e.message})`)));
  p.once("exit", (codice) => finito || cade(new Error(`${nome}: si è chiuso da solo (uscita ${codice})`)));
  figli.push(p);
};
let st = null;
let browser = null;
const pannello = (p, corpo) => fetch(st.pannello + p, corpo ? { method: "POST", body: JSON.stringify(corpo) } : undefined).then((r) => r.json());
const sql = async (q) => {
  const r = await pannello("/sql", { q });
  if (r.error) throw new Error(`${q.slice(0, 80)}: ${r.error}`);
  return r;
};
const api = async (metodo, p, corpo) => {
  const headers = { authorization: `Bearer ${st.chiaveVera}`, ...(corpo ? { "content-type": "application/json" } : {}) };
  return (await fetch(`${st.api}/api/public/v1${p}`, { method: metodo, headers, ...(corpo ? { body: JSON.stringify(corpo) } : {}) })).json();
};
/** Importo scritto nella pagina → centesimi, in ogni lingua. */
const cent = (t) => Number(t.replace(/[^\d]/g, "")) * (/[-−]/.test(t) ? -1 : 1);
const ordina = (x) => [...x].sort((a, b) => a - b).join();
const pref = (l) => (l === "it" ? "" : `/${l}`);
const riga = (t) => t.replace(/\s+/g, " ").trim();
/** Le 10 di Roma di un giorno, come istante (ora legale compresa). */
const alleDieci = (giorno) => {
  const ora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", hourCycle: "h23" }).format(new Date(`${giorno}T10:00:00Z`)));
  return `${giorno}T${String(20 - ora).padStart(2, "0")}:00:00.000Z`;
};
const PDF = { name: "una.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") };
let ip = Math.floor(Math.random() * 200);

async function pagina(larghezza) {
  // Un visitatore diverso a ogni contesto (indirizzi di documentazione): il sito limita le richieste per indirizzo.
  const ctx = await browser.newContext({ viewport: { width: larghezza, height: 900 }, timezoneId: "Europe/Rome", extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${(ip++ % 250) + 1}` } });
  await ctx.addInitScript(() => localStorage.setItem("werent.consent", JSON.stringify({ analytics: false, marketing: false, at: "2026-12-14T00:00:00Z", v: 1 })));
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.route("https://checkout.stripe.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>Stripe finto</h1>" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problemi.push(`errore js in ${page.url().split("?")[0]}: ${e.message.slice(0, 200)}`));
  return page;
}

/** Una foto JPEG vera ma inventata (il gestionale controlla il contenuto, non il nome). */
async function fotoInventata() {
  const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await p.setContent("<h1>Documento inventato</h1>");
  const b = await p.screenshot({ type: "jpeg" });
  await p.close();
  return b;
}

/** Canoni inventati per due categorie, una a chilometri illimitati, e interruttore acceso. */
async function listinoMensile(sede) {
  const listini = [
    ["COMPATTE", 2000, 15, [[30, 59, 89000], [60, 179, 79050], [180, null, 69000]]],
    ["FAM_AUT", null, null, [[30, null, 189000]]],
  ];
  for (const [codice, km, oltre, fasce] of listini) {
    const [piano] = await sql(`insert into rate_plans (rental_type, name, category_id, branch_id, valid_from, active, min_days, km_included_per_month, extra_km_cents, visible_on_website) select 'medio_lungo', 'INVENTATO ${codice}', id, '${sede}', '2026-12-01', true, 30, ${km}, ${oltre}, true from vehicle_categories where code = '${codice}' returning id`);
    for (const [da, a, canone] of fasce) await sql(`insert into rate_plan_tiers (rate_plan_id, min_days, max_days, monthly_price_cents) values ('${piano.id}', ${da}, ${a}, ${canone})`);
  }
  await pannello("/interruttore", { chiave: "site_monthly_prices_enabled", valore: true });
}

const MODULI = ["contatti", "aziende", "partner", "lavora-con-noi", "mensile"];
/** Compila ogni campo del modulo con un valore inventato adatto al suo nome, invia e torna il numero della richiesta. */
async function inviaModulo(page, email) {
  const m = page.locator(".richiesta__modulo");
  for (const c of await m.locator(".campo").all()) {
    const el = c.locator("input,select,textarea").first();
    const { tag, tipo, id } = await el.evaluate((e) => ({ tag: e.tagName, tipo: e.type, id: e.id.split("-").pop() }));
    if (tag === "SELECT") {
      await el.selectOption({ index: (await el.locator("option").count()) > 1 ? 1 : 0 });
      continue;
    }
    const valori = [
      [/pec/i.test(id), "pec.inventata@example.com"],
      [/email/i.test(id), email],
      [/vat/i.test(id), "IT01234567897"],
      [/sdi/i.test(id), "ABC1234"],
      [/phone/i.test(id), "+39 000 0000003"],
      [tipo === "date", "2027-02-01"],
      [tipo === "number", "2"],
      [tipo === "url" || /link|cv/i.test(id), "https://example.com/cv"],
    ];
    await el.fill(valori.find(([si]) => si)?.[1] ?? `Inventato ${id}`);
  }
  await m.locator(".consenso input").first().check();
  await m.locator("button[type=submit]").click();
  await page.locator(".richiesta__codice").waitFor({ timeout: 20_000 });
  return /RS-\d{4}-\d{6}/.exec(await page.locator(".richiesta__codice").innerText())?.[0];
}

async function prova() {
  const { chromium } = await import(pathToFileURL(path.join(GEST, "node_modules/playwright/index.mjs")).href);
  browser = await chromium.launch();
  const cfg = await api("GET", "/config?lang=it");
  const sede = cfg.branches.find((b) => b.code === "CAG").id;
  const economy = cfg.categories.find((c) => c.code === "ECONOMY");
  await listinoMensile(sede);
  const jpg = { name: "foto.jpg", mimeType: "image/jpeg", buffer: await fotoInventata() };
  const smart = cfg.protections.find((p) => p.name === "Smart");
  const extra = cfg.extras.find((x) => x.priceTier2Cents != null && x.priceTier2Cents !== x.priceCents);
  const seconda = cfg.categories.find((c) => c.protectionTier === 2);
  if (!extra || !seconda) throw new Error("il tariffario non ha più una seconda fascia: rivedere la prova");
  // (1.0.269) I campi nuovi degli extra dicono la versione: la prova vale anche con un gestionale più vecchio.
  const nuova = cfg.extras.some((x) => "minChargeDays" in x);
  const limitato = cfg.extras.findIndex((x) => x.code === "SEGGIOLINO_BAMBINI");
  console.log(`gestionale ${nuova ? "dalla 1.0.269" : "prima della 1.0.269"}`);
  let giro = 0;

  for (const l of LINGUE)
    for (const w of LARGHEZZE) {
      giro++;
      const n = (x) => `${l} ${w}: ${x}`;
      const page = await pagina(w);
      const foto = (x) => page.screenshot({ path: path.join(FOTO, `${x}-${l}-${w}.png`), fullPage: true });
      const vai = (p, sito = VERO) => page.goto(sito.url + pref(l) + p, { waitUntil: "networkidle", timeout: 120_000 });
      const passo = (p, dal, al, altro = "", da = "CAG") => `/prenota/${p}?da=${da}&dal=${dal}&oraDal=10:00&al=${al}&oraAl=10:00${altro}`;
      // Giorni diversi a ogni giro: le prenotazioni di prima non esauriscono la categoria.
      const g = (x) => new Date(Date.UTC(2027, 2, 1 + giro * 4 + x)).toISOString().slice(0, 10);
      const viaggio = { pickupBranchId: sede, returnBranchId: sede, pickupAt: alleDieci(g(0)), returnAt: alleDieci(g(2)), lang: l };

      /* ricerca: prezzi dell'elenco, extra di seconda fascia, sede chiusa */
      await vai(passo("auto", g(0), g(2)));
      const commerciali = new Set(cfg.categories.filter((c) => c.isCommercial).map((c) => c.id));
      const attesi = (await api("POST", "/search", viaggio)).results.filter((x) => x.available && !commerciali.has(x.categoryId)).map((x) => x.quote.totalCents);
      const mostrati = (await page.locator(".auto__totale strong").allInnerTexts()).map(cent);
      atteso(attesi.length > 0 && ordina(mostrati) === ordina(attesi), n(`prezzi dell'elenco ${ordina(mostrati)} invece di ${ordina(attesi)}`));
      await vai(passo("extra", g(0), g(2), `&cat=${seconda.id}`));
      const prezzo = await page.locator(".extra-riga").nth(cfg.extras.indexOf(extra)).innerText();
      atteso(prezzo.split("\n").some((x) => cent(x.split("/")[0]) === extra.priceTier2Cents), n(`extra di seconda fascia: ${riga(prezzo)}`));
      const limiti = await page.locator(".extra-riga").nth(limitato).locator(".extra-riga__limite").allInnerTexts();
      atteso(limiti.length === (nuova ? 2 : 1) && cent(limiti.at(-1) ?? "") === 9000 && (!nuova || limiti[0].includes("3")), n(`limiti dell'extra: ${limiti.join(" / ")}`));

      /* protezioni: franchigia in sede, mai la nota interna del tariffario; dalla 1.0.271 il testo per il cliente, se c'è */
      await vai(passo("protezione", g(0), g(2), `&cat=${economy.id}`));
      const schede = await page.locator(".prot").all();
      atteso(schede.length === cfg.protections.length, n(`${schede.length} protezioni invece di ${cfg.protections.length}`));
      for (const [i, p] of cfg.protections.entries()) {
        const voci = await schede[i].locator(".prot__cifre dt").count();
        const testo = riga(await schede[i].locator(".prot__franchigia").innerText());
        const cliente = p.byCategory?.some((c) => "damageVehicleValue" in c);
        const mostrata = Boolean(p.deductibleNote) && riga(await schede[i].innerText()).includes(riga(p.deductibleNote));
        atteso(voci <= 1 && mostrata === Boolean(cliente && p.deductibleNote) && (mostrata || !/\d/.test(testo)), n(`franchigia di ${p.name}: ${voci} importi, «${testo}»`));
      }
      await foto("protezioni");
      await vai(passo("auto", st.chiusura, new Date(Date.parse(st.chiusura) + 3 * 864e5).toISOString().slice(0, 10)));
      // (controllo di qualità del 16/12/2026, n. 9) Il ritiro in un giorno di chiusura lo ferma già il sito, sopra il riquadro
      // di ricerca, prima di chiedere al gestionale: il motivo si legge lì o, per gli altri casi, nell'elenco vuoto.
      const motivo = () => page.locator(".pagina__titolo [role=alert], .vuoto").first().innerText();
      const chiusa = riga(await motivo());
      await vai(passo("auto", "2028-02-02", "2028-02-05"));
      atteso(riga(await motivo()) !== chiusa, n(`sede chiusa: il motivo non si legge («${chiusa}»)`));

      /* prenotazione pagata e sua pagina; cambio date con la chiave vera, annullo con quella di prova */
      let prenotazione = null;
      for (const sito of [VERO, PROVA]) {
        const quale = sito === VERO ? "chiave vera" : "chiave di prova";
        await vai(passo("dati", g(0), g(2), `&cat=${economy.id}&prot=${smart.id}`), sito);
        const totale = cent(await page.locator("#riepilogo .totale strong").innerText());
        const q = await api("POST", "/quote", { ...viaggio, categoryId: economy.id, insurancePackageId: smart.id, extras: [] });
        atteso(totale === q.quote.totalCents, n(`${quale}, totale ${totale} invece di ${q.quote.totalCents}`));
        const email = `cliente.${l}.${w}.${sito.porta}@example.com`;
        for (const [k, v] of Object.entries({ firstName: "Persona", lastName: "Di Prova", email, phone: `+39 000 000 ${1000 + giro}`, nascita: "1990-05-10" })) await page.locator(`[id$="-${k}"]`).fill(v);
        await page.locator(".consenso input").nth(0).check();
        await page.locator(".consenso input").nth(1).check();
        await page.locator("#modulo-dati button[type=submit]").click();
        await page.waitForURL("https://checkout.stripe.com/**", { timeout: 30_000 });
        const pagato = await pannello("/paga", { sessione: page.url().split("/").pop() });
        await page.goto(pagato.successUrl.replace(VERO.url, sito.url), { waitUntil: "networkidle" });
        const codice = await page.locator("[data-testid=booking-code]").innerText();
        atteso(codice.includes(sito === VERO ? "WR-" : "PROVA-"), n(`${quale}, numero ${codice}`));
        await page.locator(".esito__azioni a").first().click();
        // (18/12/2026) Anche l'esito ora ha la scheda del noleggio: si aspetta davvero la pagina della prenotazione.
        await page.waitForURL(/\/prenotazione\/(?!esito)[^/?]+\?t=/, { timeout: 30_000 });
        await page.locator(".riepilogo .totale strong").waitFor({ timeout: 30_000 });
        await page.waitForLoadState("networkidle");
        atteso(cent(await page.locator(".riepilogo .totale strong").innerText()) === totale, n(`${quale}, totale diverso nella pagina della prenotazione`));
        const u = new URL(page.url());
        if (sito === VERO) {
          prenotazione = { code: u.pathname.split("/").pop(), t: u.searchParams.get("t"), email };
          const cambio = page.locator('section[aria-labelledby="t-cambio"]');
          await cambio.locator("button").first().click();
          await cambio.locator('[name="al"]').fill(g(3));
          await cambio.locator("button[type=submit]").click();
          await cambio.locator("textarea").waitFor({ timeout: 20_000 });
          await cambio.locator(".btn--primario").click();
          await cambio.locator("[role=status]").waitFor({ timeout: 20_000 });
          atteso(/RS-\d{4}-\d{6}/.test(await cambio.innerText()), n("cambio date senza numero"));
        } else {
          const gestisci = page.locator('section[aria-labelledby="t-ritiro"]');
          await gestisci.locator(".btn--contorno").last().click();
          await gestisci.locator(".btn--scuro").click();
          await gestisci.locator(".btn--scuro").waitFor({ state: "detached", timeout: 20_000 });
          const avviso = riga(await page.locator(".avviso-riga").first().innerText());
          atteso(l === "it" || !/client|sito/i.test(avviso), n(`annullata con testo italiano: «${avviso}»`));
        }
        await foto(`prenotazione-${sito.porta}`);
      }

      /* area cliente con il codice via email, segnalazioni spente e poi accese */
      await vai("/accedi");
      await page.locator(".accedi__modulo input[type=email]").fill(prenotazione.email);
      await page.locator(".accedi__modulo button[type=submit]").click();
      await page.locator(".campo-codice").waitFor({ timeout: 20_000 });
      // Sei cifre da sole: la conferma, già in posta, ha anche il numero della prenotazione (WR-2026-000001).
      const codice = await aspetta("codice via email", async () => (await pannello(`/posta?a=${prenotazione.email}`)).map((m) => /(?<![-\d])\d{6}(?!\d)/.exec(m.testo)?.[0]).filter(Boolean).pop(), 15_000);
      await page.locator(".campo-codice").fill(codice);
      await page.locator(".accedi__modulo button[type=submit]").click();
      await page.waitForURL(/\/area$/, { timeout: 30_000 });
      await vai("/area/prenotazioni");
      atteso(await page.getByText(prenotazione.code).count(), n("area cliente senza la prenotazione"));
      await pannello("/interruttore", { chiave: "site_reports_enabled", valore: false });
      await pausa(1_200); // il sito tiene il catalogo un secondo in memoria
      await vai("/area/segnalazioni");
      atteso((await page.locator(".segnala-modulo").count()) === 0, n("segnalazioni spente ma c'è il modulo"));
      await pannello("/interruttore", { chiave: "site_reports_enabled", valore: true });
      await pausa(1_200);
      await vai("/area/segnalazioni");
      const seg = page.locator(".segnala-modulo");
      await seg.locator('select[name="noleggio"]').selectOption(prenotazione.code);
      await seg.locator('select[name="tipo"]').selectOption("guasto");
      await seg.locator('input[name="guida"]').nth(1).check();
      await seg.locator('textarea[name="testo"]').fill("Testo inventato per la prova.");
      await seg.locator('input[type="file"]').setInputFiles(PDF);
      await seg.locator("button[type=submit]").click();
      await page.locator(".segnala-fatta button.btn--contorno:not([disabled])").waitFor({ timeout: 20_000 });
      await pannello("/giro", {});
      const [arrivata] = await sql("select urgent, conversation_id is not null as conversazione, (select count(*)::int from exception_items) as eccezioni from site_requests where kind = 'segnalazione' order by created_at desc limit 1");
      atteso(arrivata?.urgent && arrivata.conversazione && arrivata.eccezioni > 0, n(`segnalazione arrivata male: ${JSON.stringify(arrivata)}`));

      /* check-in: la stessa persona due volte (avviso), due conducenti, foto, accettazione, patente cambiata, annullata */
      await vai(`/checkin/${prenotazione.code}?t=${prenotazione.t}`);
      const modulo = page.locator("form.checkin-modulo");
      // Nome e data di nascita diversi: con gli stessi il gestionale riconosce la stessa persona anche se cambia la patente.
      const persona = (k) => ({ firstName: k === 1 ? "Persona" : "Seconda", lastName: "Di Prova", birthDate: `199${k}-01-01`, licenseNumber: `PROVA${giro}X${k}`, licenseCountry: "IT", licenseIssuedBy: "Ufficio di prova", licenseExpiresOn: "2031-01-01", idDocumentNumber: `AA000${giro}${k}`, idDocumentExpiresOn: "2032-01-01" });
      const aggiungi = page.locator('section[aria-labelledby="t-conducenti"] > div > button');
      const riempi = async (dati) => {
        // (controllo di qualità del 16/12/2026, n. 27) Il paese della patente è un elenco: si sceglie, non si scrive.
        for (const [k, v] of Object.entries(dati)) await modulo.locator(`${k === "licenseCountry" ? "select" : "input"}[id$="-${k}"]`)[k === "licenseCountry" ? "selectOption" : "fill"](v);
        await modulo.locator('select[id$="-idDocumentType"]').selectOption({ index: 3 });
        await modulo.locator("button[type=submit]").click();
      };
      const conducente = async (dati, quanti) => {
        await riempi(dati);
        await modulo.waitFor({ state: "detached", timeout: 20_000 });
        const visti = await page.locator(".checkin-conducente").count();
        atteso(visti === quanti, n(`check-in, ${visti} conducenti invece di ${quanti}`));
      };
      const avviso = page.locator(".area-corpo > .avviso-riga--errore");
      await conducente(persona(1), 1);
      await aggiungi.click();
      if (nuova) {
        // (1.0.269) Rifiutato accanto al modulo, che resta aperto con i dati scritti; poi un conducente troppo giovane.
        const errore = modulo.locator(".campo__errore[role=alert]");
        await riempi(persona(1));
        await errore.waitFor({ timeout: 20_000 });
        const doppio = riga(await errore.innerText());
        atteso(doppio.includes("«") || doppio.includes("„") || doppio.includes("“"), n(`conducente doppio senza il posto: ${doppio}`));
        atteso((await modulo.locator('input[id$="-licenseNumber"]').inputValue()) === persona(1).licenseNumber, n("conducente doppio: dati scritti persi"));
        atteso((await page.locator(".checkin-conducente").count()) === 1, n("conducente doppio: il primo non c'è più"));
        await foto("checkin-doppione");
        await riempi({ ...persona(2), birthDate: "2005-01-01" });
        await errore.filter({ hasText: "23" }).waitFor({ timeout: 20_000 }).catch(() => problemi.push(n("età della categoria non detta nel check-in")));
        await conducente(persona(2), 2);
      } else {
        await conducente(persona(1), 1);
        await avviso.waitFor({ timeout: 20_000 }).catch(() => problemi.push(n("check-in, conducente spostato senza avviso")));
        await foto("checkin-doppione");
        // Di nuovo al primo posto: il doppione che sparisce è l'aggiuntivo, quindi solo una nota.
        await aggiungi.click();
        await conducente(persona(1), 1);
        atteso((await avviso.count()) === 0 && (await page.locator(".area-corpo > .avviso-riga[role=status]").count()) > 0, n("check-in, aggiuntivo doppione senza la nota neutra"));
        await aggiungi.click();
        await conducente(persona(2), 2);
      }
      const slot = page.locator(".checkin-doc-conducente .doc-slot");
      atteso((await slot.count()) === 8, n(`check-in, ${await slot.count()} foto invece di 8`));
      for (let i = 0; i < (await slot.count()); i++) {
        await slot.nth(i).locator('input[type="file"]').setInputFiles(jpg);
        await slot.nth(i).locator(".stato").waitFor({ timeout: 20_000 });
      }
      const condizioni = page.locator('section[aria-labelledby="t-condizioni"]');
      await condizioni.locator("form").waitFor({ timeout: 20_000 });
      for (const s of await condizioni.locator('input[type="checkbox"]').all()) await s.check();
      await condizioni.locator('input[autocomplete="name"]').fill("Persona Di Prova");
      await condizioni.locator("button[type=submit]").click();
      await page.locator(".area-corpo .esito").waitFor({ timeout: 20_000 });
      const registrato = async () => (await sql(`select o.completed_at is not null as completo, o.signer_name as nome from online_checkins o join reservations r on r.id = o.reservation_id where r.code = '${prenotazione.code}'`))[0];
      const fatto = await registrato();
      atteso(fatto?.completo && fatto.nome === "Persona Di Prova", n(`check-in non completo nel gestionale: ${JSON.stringify(fatto)}`));
      await foto("checkin-fatto");
      await page.locator(".checkin-conducente button").first().click();
      await conducente({ ...persona(1), licenseNumber: `CAMBIATA${giro}` }, 2);
      atteso((await page.locator(".area-corpo > .avviso-riga[role=status]").count()) > 0 && !(await registrato())?.completo, n("patente cambiata: foto e accettazione non risultano da rifare"));
      if (nuova) {
        // (1.0.269) L'ora del ritiro passa con la pagina aperta: l'annullo è rifiutato e il motivo prende il posto del bottone.
        const dove = `/prenotazione/${prenotazione.code}?t=${prenotazione.t}`;
        const gestisci = page.locator('section[aria-labelledby="t-ritiro"]');
        const motivo = gestisci.locator(".no-annullo");
        const prima = await sql(`select pickup_at::text as ritiro, source::text as origine from reservations where code = '${prenotazione.code}'`);
        await vai(dove);
        await gestisci.locator("button.btn--contorno").last().click();
        await sql(`update reservations set pickup_at = now() - interval '2 hours' where code = '${prenotazione.code}'`);
        await gestisci.locator(".btn--scuro").click();
        await motivo.waitFor({ timeout: 20_000 });
        const iniziata = riga(await motivo.innerText());
        await vai(dove);
        atteso(riga(await motivo.innerText()) === iniziata && (await gestisci.locator("button").count()) === 0, n("ora del ritiro passata: motivo o bottone sbagliati dopo il ricaricamento"));
        await foto("annullo-no");
        await sql(`update reservations set pickup_at = '${prima[0].ritiro}', source = 'broker' where code = '${prenotazione.code}'`);
        await vai(dove);
        const broker = riga(await motivo.innerText());
        atteso(broker !== iniziata && (await gestisci.locator("button").count()) === 0, n(`broker: «${broker}»`));
        await sql(`update reservations set source = '${prima[0].origine}' where code = '${prenotazione.code}'`);
        // (1.0.270) Un altro invio sta già annullando: avviso al posto del bottone, poi la pagina trova da sola l'esito.
        const segno = `annullo-sito:' || (select id from reservations where code = '${prenotazione.code}')`;
        await sql(`insert into jobs (kind, idempotency_key, payload, status, locked_at, max_attempts) values ('annullo_sito', '${segno}, '{}', 'in_corso', now(), 5)`);
        await vai(dove);
        await gestisci.locator("button.btn--contorno").last().click();
        await gestisci.locator(".btn--scuro").click();
        await gestisci.locator(".annullo-in-corso").waitFor({ timeout: 20_000 });
        atteso((await gestisci.locator("button").count()) === 0, n("annullo già in corso: il bottone c'è ancora"));
        await foto("annullo-in-corso");
        await sql(`delete from jobs where idempotency_key = '${segno}`);
      }
      const annullata = await api("POST", `/bookings/${prenotazione.code}/cancel`, { t: prenotazione.t });
      atteso(annullata.booking?.state === "annullata", n(`annullo non riuscito: ${JSON.stringify(annullata).slice(0, 200)}`));
      if (nuova) {
        await page.locator(".annullo-in-corso").waitFor({ state: "detached", timeout: 20_000 });
        await foto("annullo-finito");
      }
      await vai(`/checkin/${prenotazione.code}?t=${prenotazione.t}`);
      atteso((await page.locator("form.checkin-modulo, .checkin-conducente button, .doc-slot input").count()) === 0, n("check-in ancora aperto dopo l'annullo"));

      /* canoni del mensile */
      await vai("/mensile");
      const canoni = page.locator("section[aria-labelledby=t-canoni]");
      const listino = (await api("GET", `/mensile?branchId=${sede}&lang=${l}`)).categories.flatMap((c) => c.prices.map((x) => x.monthlyPriceCents));
      const visti = (await canoni.locator(".canoni__fasce strong").allInnerTexts()).map(cent);
      atteso(listino.length === 4 && visti.join() === listino.join(), n(`canoni ${visti} invece di ${listino}`));
      await foto("mensile");
      await page.context().close();

      /* moduli: ognuno da un visitatore diverso, per il limite di invii */
      for (const via of MODULI) {
        const p = await pagina(w);
        await p.goto(`${VERO.url}${pref(l)}/${via}`, { waitUntil: "networkidle", timeout: 120_000 });
        const email = `${via.replaceAll("-", "")}.${l}.${w}@example.com`;
        const numero = await inviaModulo(p, email).catch((e) => problemi.push(n(`modulo ${via}: ${e.message.slice(0, 200)}`)) && null);
        if (numero) {
          const [r] = await sql(`select email, conversation_id is not null as conversazione from site_requests where code = '${numero}'`);
          atteso(r?.email === email && r.conversazione, n(`modulo ${via} arrivato male: ${JSON.stringify(r)}`));
        }
        await p.context().close();
      }
      console.log(`${l} ${w}: fatto`);
    }
}

try {
  const prese = [];
  for (const p of PORTE) if (await occupata(p)) prese.push(p);
  if (prese.length) throw new Error(`porte già in uso: ${prese.join(", ")}. Chiudere chi le occupa e riprovare`);
  rmSync(STATO, { force: true });
  // tsx caricato nello stesso processo, non con la sua riga di comando: su Windows il processo figlio resterebbe vivo.
  avvia("gestionale vero", ["--import", pathToFileURL(path.join(GEST, "node_modules/tsx/dist/loader.mjs")).href, "scripts/gestionale-vero.mts", STATO], { GESTIONALE: GEST, SITO_URL: VERO.url });
  st = await Promise.race([caduta, aspetta("gestionale vero", () => JSON.parse(readFileSync(STATO, "utf8")), 180_000)]);
  for (const [sito, chiave] of [
    [VERO, st.chiaveVera],
    [PROVA, st.chiaveProva],
  ]) {
    const finto = "http://127.0.0.1:9"; // le pagine nuove non usano Supabase: un indirizzo locale che non risponde
    const env = { WERENT_API_URL: st.api, WERENT_API_KEY: chiave, VITE_BOOKING_ENGINE: "werent", VITE_SUPABASE_URL: finto, VITE_SUPABASE_PUBLISHABLE_KEY: "finta", SUPABASE_URL: finto, SUPABASE_PUBLISHABLE_KEY: "finta", SUPABASE_SERVICE_ROLE_KEY: "finta", STRIPE_SECRET_KEY: "", TURNSTILE_SECRET_KEY: "" };
    avvia(`sito sulla porta ${sito.porta}`, ["node_modules/vite/bin/vite.js", "dev", "--port", String(sito.porta), "--strictPort"], env);
    await Promise.race([caduta, aspetta(`sito sulla porta ${sito.porta}`, () => fetch(sito.url).then((r) => r.ok))]);
  }
  await Promise.race([caduta, prova()]);
} catch (e) {
  const aperta = browser?.contexts().at(-1)?.pages().at(-1);
  await aperta?.screenshot({ path: path.join(FOTO, "interrotta.png"), fullPage: true }).catch(() => null);
  problemi.push(`prova interrotta${aperta ? ` in ${new URL(aperta.url()).pathname}` : ""}: ${e instanceof Error ? e.message.slice(0, 600) : e}`);
} finally {
  finito = true;
  await browser?.close();
  if (st) await pannello("/fine", {}).catch(() => null); // chiude l'API e cancella il database
  for (const p of figli) p.kill();
  if (figli.length) rmSync(STATO, { force: true }); // contiene le chiavi del database di prova
}
console.log(problemi.length ? `PROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : "Nessun problema");
process.exit(problemi.length ? 1 : 0);
