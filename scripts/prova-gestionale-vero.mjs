// Prova del sito contro il gestionale VERO in locale (16/12/2026): il gestionale finto risponde come ce lo aspettiamo noi,
// quello vero come è. Avvia da solo il gestionale (scripts/gestionale-vero.mts, database di prova creato e buttato) e due
// siti, con la chiave vera e con quella di prova; alla fine chiude tutto. Dati inventati, niente esce dal PC.
//   node scripts/prova-gestionale-vero.mjs [lingue] [larghezze] [cartella delle schermate]
//   node scripts/prova-gestionale-vero.mjs it,de,ar 1440,390
// Servono PostgreSQL locale acceso e ..\werent-management-system con i pacchetti installati (o GESTIONALE=<cartella>).
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const GEST = path.resolve(process.env.GESTIONALE ?? "../werent-management-system");
const LINGUE = (process.argv[2] ?? "it,de,ar").split(",");
const LARGHEZZE = (process.argv[3] ?? "1440,390").split(",").map(Number);
const FOTO = path.resolve(process.argv[4] ?? "prove-locali/gestionale-vero");
const STATO = path.resolve("prove-locali/gestionale-vero.json");
const VERO = { porta: 3097, url: "http://localhost:3097" };
const PROVA = { porta: 3096, url: "http://localhost:3096" };
mkdirSync(FOTO, { recursive: true });
rmSync(STATO, { force: true });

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
const figli = [];
const avvia = (argomenti, env) => figli.push(spawn(process.execPath, argomenti, { env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "inherit"] }));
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

async function prova() {
  const { chromium } = await import(pathToFileURL(path.join(GEST, "node_modules/playwright/index.mjs")).href);
  browser = await chromium.launch();
  const cfg = await api("GET", "/config?lang=it");
  const sede = cfg.branches.find((b) => b.code === "CAG").id;
  const economy = cfg.categories.find((c) => c.code === "ECONOMY");
  const smart = cfg.protections.find((p) => p.name === "Smart");
  const extra = cfg.extras.find((x) => x.priceTier2Cents != null && x.priceTier2Cents !== x.priceCents);
  const seconda = cfg.categories.find((c) => c.protectionTier === 2);
  if (!extra || !seconda) throw new Error("il tariffario non ha più una seconda fascia: rivedere la prova");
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
      await vai(passo("auto", st.chiusura, new Date(Date.parse(st.chiusura) + 3 * 864e5).toISOString().slice(0, 10)));
      const chiusa = riga(await page.locator(".vuoto").innerText());
      await vai(passo("auto", "2028-02-02", "2028-02-05"));
      atteso(riga(await page.locator(".vuoto").innerText()) !== chiusa, n(`sede chiusa: il motivo non si legge («${chiusa}»)`));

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
        await page.locator("button[type=submit]").click();
        await page.waitForURL("https://checkout.stripe.com/**", { timeout: 30_000 });
        const pagato = await pannello("/paga", { sessione: page.url().split("/").pop() });
        await page.goto(pagato.successUrl.replace(VERO.url, sito.url), { waitUntil: "networkidle" });
        const codice = await page.locator("[data-testid=booking-code]").innerText();
        atteso(codice.includes(sito === VERO ? "WR-" : "PROVA-"), n(`${quale}, numero ${codice}`));
        await page.locator(".esito__azioni a").first().click();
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
      const codice = await aspetta("codice via email", async () => /\b(\d{6})\b/.exec((await pannello(`/posta?a=${prenotazione.email}`)).pop()?.testo ?? "")?.[1], 15_000);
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

      /* check-in: la stessa persona due volte (avviso), foto, accettazione */
      await vai(`/checkin/${prenotazione.code}?t=${prenotazione.t}`);
      const modulo = page.locator("form.checkin-modulo");
      const dati = { firstName: "Persona", lastName: "Di Prova", birthDate: "1990-01-01", licenseNumber: `PROVA${giro}X`, licenseCountry: "IT", licenseIssuedBy: "Ufficio di prova", licenseExpiresOn: "2031-01-01", idDocumentNumber: `AA0000${giro}`, idDocumentExpiresOn: "2032-01-01" };
      const conducente = async () => {
        for (const [k, v] of Object.entries(dati)) await modulo.locator(`input[id$="-${k}"]`).fill(v);
        await modulo.locator('select[id$="-idDocumentType"]').selectOption({ index: 3 });
        await modulo.locator("button[type=submit]").click();
      };
      const avviso = page.locator(".area-corpo > .avviso-riga--errore");
      await conducente();
      await page.locator(".checkin-conducente").waitFor({ timeout: 20_000 });
      await page.locator('section[aria-labelledby="t-conducenti"] > div > button').click();
      await conducente();
      await avviso.waitFor({ timeout: 20_000 }).catch(() => problemi.push(n("check-in, conducente spostato senza avviso")));
      await foto("checkin-doppione");
      await page.context().close();
      console.log(`${l} ${w}: fatto`);
    }
}

try {
  avvia([path.join(GEST, "node_modules/tsx/dist/cli.mjs"), "scripts/gestionale-vero.mts", STATO], { GESTIONALE: GEST, SITO_URL: VERO.url });
  st = await aspetta("gestionale vero", () => JSON.parse(readFileSync(STATO, "utf8")), 180_000);
  for (const [sito, chiave] of [
    [VERO, st.chiaveVera],
    [PROVA, st.chiaveProva],
  ]) {
    const finto = "http://127.0.0.1:9"; // le pagine nuove non usano Supabase: un indirizzo locale che non risponde
    const env = { WERENT_API_URL: st.api, WERENT_API_KEY: chiave, VITE_BOOKING_ENGINE: "werent", VITE_SUPABASE_URL: finto, VITE_SUPABASE_PUBLISHABLE_KEY: "finta", SUPABASE_URL: finto, SUPABASE_PUBLISHABLE_KEY: "finta", SUPABASE_SERVICE_ROLE_KEY: "finta", STRIPE_SECRET_KEY: "", TURNSTILE_SECRET_KEY: "" };
    avvia(["node_modules/vite/bin/vite.js", "dev", "--port", String(sito.porta), "--strictPort"], env);
    await aspetta(`sito sulla porta ${sito.porta}`, () => fetch(sito.url).then((r) => r.ok));
  }
  await prova();
} catch (e) {
  problemi.push(`prova interrotta: ${e instanceof Error ? e.message.slice(0, 600) : e}`);
} finally {
  await browser?.close();
  if (st) await pannello("/fine", {}).catch(() => null); // chiude l'API e cancella il database
  for (const p of figli) p.kill();
  rmSync(STATO, { force: true }); // contiene le chiavi del database di prova
}
console.log(problemi.length ? `PROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : "Nessun problema");
process.exit(problemi.length ? 1 : 0);
