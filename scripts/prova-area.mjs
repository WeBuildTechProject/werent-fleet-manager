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
      grezzi: /\{[a-z_]+\}|sito\.[a-z_]+\./.test(document.body.innerText),
      salti,
    };
  });
  const p = [];
  if (r.h1 !== 1) p.push(`h1: ${r.h1}`);
  if (r.campi) p.push(`campi senza etichetta: ${r.campi}`);
  if (r.senzaNome.length) p.push(`senza nome: ${r.senzaNome.join(" ; ")}`);
  if (r.doppi.length) p.push(`id doppi: ${r.doppi.join(",")}`);
  if (r.largo) p.push("scorre in orizzontale");
  if (r.grezzi) p.push("segnaposto o chiavi non tradotte a vista");
  if (r.salti) p.push("salto nell'ordine dei titoli");
  if (p.length) problemi.push(`${nome}: ${p.join(" | ")}`);
  return r;
}

async function foto(page, nome) {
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

    // --- Accedi: link per email (unico modo attivo), altri modi «in arrivo»
    let r = await vai("/accedi");
    atteso(r.headers()["x-robots-tag"]?.includes("noindex"), `${n("accedi")}: manca X-Robots-Tag`);
    const c = await controlla(page, n("accedi"));
    atteso(c.robots.includes("noindex"), `${n("accedi")}: manca noindex`);
    if (l === "ar") atteso(c.dir === "rtl", `${n("accedi")}: arabo non rtl`);
    await foto(page, n("p8-accedi"));
    await page.locator("form button[type=submit]").click();
    atteso(await page.locator("[aria-invalid=true]").count(), `${n("accedi")}: email vuota non segnalata`);
    await page.locator("input[type=email]").fill("cliente.prova@example.test");
    await page.locator("form button[type=submit]").click();
    await page.locator(".esito").waitFor({ timeout: 20_000 });
    await foto(page, n("p8-accedi-inviato"));
    const link = await fetch(`${FINTO}/__prova/link-accesso?email=cliente.prova@example.test`).then((x) => x.json());
    atteso(link.url, `${n("accedi")}: il gestionale finto non ha ricevuto la richiesta di link`);

    // --- Arrivo dal link: niente scambio finché non si preme «Entra»; poi la sessione nel cookie HttpOnly
    await page.goto(link.url.replace("http://localhost:3000", SITE).replace("/area-riservata", `${pref(l)}/area-riservata`), { waitUntil: "networkidle" });
    atteso(!page.url().includes("accesso="), `${n("area-riservata")}: il codice resta nell'indirizzo`);
    await controlla(page, n("area-riservata"));
    await foto(page, n("p8-entra"));
    await page.locator(".esito button").click();
    await page.waitForURL(/\/area$/, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    const biscotti = await ctx.cookies();
    const sess = biscotti.find((b) => b.name === "__Host-werent_area");
    atteso(sess && sess.httpOnly && sess.secure && sess.sameSite === "Lax", `${n("area")}: cookie di sessione assente o non HttpOnly/Secure/Lax`);
    atteso(!(await page.evaluate(() => document.cookie.includes("werent_area"))), `${n("area")}: sessione leggibile dagli script`);
    await page.getByText("WR-PROVA-900001").first().waitFor({ timeout: 20_000 });
    await controlla(page, n("area"));
    await foto(page, n("p8-area"));
    for (const s of ["prenotazioni", "profilo", "documenti"]) {
      await vai(`/area/${s}`);
      await page.locator(".area-corpo").waitFor();
      await page.waitForTimeout(400);
      await controlla(page, n(`area-${s}`));
      await foto(page, n(`p8-area-${s}`));
    }
    atteso(await page.getByText("PROVA/2026/1").count(), `${n("documenti")}: fattura di prova non mostrata`);
    // Uscita: il cookie se ne va e le pagine dell'area chiedono di entrare
    await page.locator(".area-esci").click();
    await page.waitForURL(/accedi\?uscito=1$/, { timeout: 30_000 });
    atteso(!(await ctx.cookies()).some((b) => b.name === "__Host-werent_area"), `${n("esci")}: cookie rimasto`);
    await vai("/area/prenotazioni");
    await page.locator(".avviso-riga").first().waitFor();
    atteso(await page.locator(`a[href$="/accedi"]`).count(), `${n("area senza sessione")}: manca il rimando ad Accedi`);
    await foto(page, n("p8-area-scaduta"));
    await vai("/registrati");
    await controlla(page, n("registrati"));
    await foto(page, n("p8-registrati"));

    // --- Check-in online (P11): pagina «in arrivo», codice tolto dall'indirizzo
    await vai("/checkin/WR-PROVA-900001?t=codice-di-gestione-finto-0001");
    atteso(!page.url().includes("t="), `${n("checkin")}: il codice resta nell'indirizzo`);
    await controlla(page, n("checkin"));
    await foto(page, n("p11-checkin"));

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
      atteso(/gclid/.test(testo) && /UTM/.test(testo) && /sessionStorage/.test(testo), `${n(p)}: gclid/UTM/sessionStorage non citati`);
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

// --- Anteprima: riquadro «Bozza» con l'avviso del consulente privacy, X-Robots-Tag ovunque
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
    const bozza = await page.locator(".legale-avviso--bozza").innerText().catch(() => "");
    const consulente = /cookie|privacy/.test(p);
    atteso(bozza.length > 0, `anteprima ${p}: manca il riquadro Bozza`);
    atteso(consulente ? bozza.split(/[.:]/).length > 2 && (await page.locator(".legale-avviso--bozza strong").count()) === 1 : (await page.locator(".legale-avviso--bozza strong").count()) === 0, `anteprima ${p}: avviso del consulente ${consulente ? "assente" : "di troppo"}`);
    await page.screenshot({ path: path.join(out, `anteprima${p.replaceAll("/", "-")}.png`), fullPage: false });
  }
  esiti.push("anteprima: fatto");
  await ctx.close();
}

await browser.close();
console.log(esiti.join("\n"));
console.log(problemi.length ? `PROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : "Nessun problema");
process.exit(problemi.length ? 1 : 0);
