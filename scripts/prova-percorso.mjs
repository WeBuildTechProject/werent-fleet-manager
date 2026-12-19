// Prova nel browser del sito nuovo (pacchetti P4 e P5) con il gestionale finto: vetrine, percorso di prenotazione
// completo fino all'esito, pagine d'errore, nastro di prova, controlli semplici di accessibilità. Nulla viene pubblicato,
// dati inventati. Servono il gestionale finto (node scripts/gestionale-finto.mjs) e il sito in locale collegato a lui.
//   PLAYWRIGHT=<cartella di playwright> node scripts/prova-percorso.mjs <cartella delle schermate> [lingue] [larghezze]
//   es.: ... prova-percorso.mjs prove-locali/p5 it,en,ar 1440,390
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const FINTO = process.env.FINTO_URL ?? "http://localhost:8099";
const out = path.resolve(process.argv[2] ?? "prove-locali/p5");
const LINGUE = (process.argv[3] ?? "it,en,ar").split(",");
const LARGHEZZE = (process.argv[4] ?? "1440,390").split(",").map(Number);
mkdirSync(out, { recursive: true });
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const VETRINE = ["/", "/furgoni", "/mensile", "/sedi", "/sedi/cag", "/contatti", "/chi-siamo", "/lavora-con-noi", "/aziende", "/partner", "/first", "/app"];
const finto = (body) =>
  fetch(`${FINTO}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const azzera = () => fetch(`${FINTO}/__prova/azzera`, { method: "POST" });
const pref = (l) => (l === "it" ? "" : `/${l}`);
/** Date di prova: tra 20 e 23 giorni (nessun preavviso o stagione in gioco). */
const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const ricerca = `da=CAG&dal=${giorno(20)}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00`;

const esiti = [];
const problemi = [];
const browser = await chromium.launch();

/** Controlli semplici: lingua e direzione, un solo h1, campi con etichetta, bottoni e link con un nome, id doppi, scorrimento orizzontale. */
async function controlla(page, nome) {
  const r = await page.evaluate(() => {
    const nomeAcc = (el) =>
      (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.textContent || el.getAttribute("title") || "").trim() ||
      [...el.querySelectorAll("img[alt]")].map((i) => i.alt).join("");
    const campi = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((el) => {
      if (el.closest("[aria-hidden=true]")) return false;
      const id = el.id;
      return !(el.getAttribute("aria-label") || el.closest("label") || (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)));
    });
    const senzaNome = [...document.querySelectorAll("button, a[href]")].filter((el) => !el.closest("[aria-hidden=true]") && !nomeAcc(el));
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    const doppi = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
    const imgSenzaAlt = [...document.querySelectorAll("img:not([alt])")].length;
    return {
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      h1: document.querySelectorAll("h1").length,
      campi: campi.map((c) => c.outerHTML.slice(0, 80)),
      senzaNome: senzaNome.map((c) => c.outerHTML.slice(0, 80)),
      doppi,
      imgSenzaAlt,
      largo: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  const p = [];
  if (r.h1 !== 1) p.push(`h1: ${r.h1}`);
  if (r.campi.length) p.push(`campi senza etichetta: ${r.campi.join(" ; ")}`);
  if (r.senzaNome.length) p.push(`bottoni/link senza nome: ${r.senzaNome.join(" ; ")}`);
  if (r.doppi.length) p.push(`id doppi: ${r.doppi.join(",")}`);
  if (r.imgSenzaAlt) p.push(`img senza alt: ${r.imgSenzaAlt}`);
  if (r.largo) p.push("scorre in orizzontale");
  if (p.length) problemi.push(`${nome}: ${p.join(" | ")}`);
  return r;
}

for (const lingua of LINGUE) {
  for (const w of LARGHEZZE) {
    const tel = w < 700;
    const ctx = await browser.newContext({
      viewport: { width: w, height: tel ? 844 : 900 },
      locale: lingua === "zh" ? "zh-CN" : lingua,
      timezoneId: "Europe/Rome",
      // Il sito frena chi prenota troppo dallo stesso indirizzo (6 ogni 10 minuti): in locale l'indirizzo lo dà
      // x-forwarded-for (src/lib/antispam.server.ts), così ogni giro della prova è un «visitatore» diverso.
      extraHTTPHeaders: { "x-forwarded-for": `10.0.${LINGUE.indexOf(lingua)}.${w % 250}` },
      ...(tel ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
    });
    // (16/12/2026) Le misurazioni partono solo con il consenso: qui è già dato, senza lo prova prova-consenso.mjs.
    await ctx.addInitScript(() => localStorage.setItem("werent.consent", JSON.stringify({ necessary: true, analytics: true, marketing: true })));
    const page = await ctx.newPage();
    const errori = [];
    page.on("pageerror", (e) => errori.push(e.message));
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource|favicon|gtag|googletag|google-analytics/i.test(m.text()) && errori.push(m.text()));
    const foto = (nome) => page.screenshot({ path: path.join(out, `${lingua}-${w}-${nome}.png`), fullPage: true, style: "main > .sezione { content-visibility: visible !important }" });
    const tag = `${lingua} ${w}`;

    // Vetrine (tutte in italiano; nelle altre lingue home, sedi e aziende).
    for (const v of lingua === "it" ? VETRINE : ["/", "/sedi/cag", "/aziende"]) {
      const res = await page.goto(SITE + pref(lingua) + (v === "/" && lingua !== "it" ? "" : v), { waitUntil: "networkidle" });
      await page.waitForTimeout(300);
      await controlla(page, `${tag} ${v}`);
      await foto(`vetrina${v === "/" ? "-home" : v.replace(/\//g, "-")}`);
      esiti.push(`${tag} ${v}: HTTP ${res?.status()}`);
    }

    // Percorso completo. In italiano a 1440: chiave di prova dell'anteprima (siteTest) → nastro e codice PROVA-.
    await azzera();
    const prova = lingua === "it" && w === 1440;
    await finto({ siteTest: prova });
    await new Promise((r) => setTimeout(r, 1_500));
    await page.goto(`${SITE}${pref(lingua)}/`, { waitUntil: "networkidle" });
    await page.selectOption(".ricerca select[name=da]", "CAG");
    await page.fill(".ricerca input[name=dal]", giorno(20));
    await page.fill(".ricerca input[name=al]", giorno(23));
    await page.click(".ricerca__invia");
    await page.waitForURL(/\/prenota\/auto/);
    await foto("1-auto-caricamento").catch(() => {});
    await page.waitForSelector(".auto__prezzo button");
    await controlla(page, `${tag} auto`);
    // (revisione del 15/12/2026) Motivo dell'auto non disponibile: mai il testo generico d'errore.
    const motivo = (await page.locator(".auto--esaurita .auto__motivo").first().textContent())?.trim();
    const atteso = { it: "Non disponibile per queste date", en: "Not available for these dates" }[lingua];
    if (!motivo || (atteso && motivo !== atteso)) problemi.push(`${tag} auto: motivo della non disponibilità «${motivo}»`);
    await foto("1-auto");
    await page.locator(".auto__prezzo button").first().click();
    await page.locator('[data-testid="auto-continua"]').first().click();
    await page.waitForURL(/\/prenota\/protezione/);
    await page.waitForSelector(".prot");
    await page.waitForSelector(".totale strong");
    await controlla(page, `${tag} protezione`);
    await foto("2-protezione");
    await page.locator(".prot").nth(1).click();
    await page.locator(".azioni-passo .btn").click();
    await page.waitForURL(/\/prenota\/extra/);
    await page.waitForSelector(".extra-riga");
    await page.locator('[data-testid="extra-piu"]').first().click();
    await page.waitForTimeout(500);
    await controlla(page, `${tag} extra`);
    await foto("3-extra");
    await page.locator(".azioni-passo .btn").click();
    await page.waitForURL(/\/prenota\/dati/);
    await page.waitForSelector("form .blocco");
    // Prima un invio vuoto: i campi si segnano.
    await page.locator("form button[type=submit]").click();
    await page.waitForTimeout(300);
    await foto("4-dati-errori");
    await page.fill("input[autocomplete=given-name]", "Ada");
    await page.fill("input[autocomplete=family-name]", "Prova");
    await page.fill("input[autocomplete=email]", "ada.prova@example.test");
    await page.fill("input[autocomplete=tel]", "+39 000 000 0000");
    await page.fill("input[autocomplete=bday]", "1990-05-05");
    const caselle = page.locator(".consenso input");
    await caselle.nth(0).check();
    await caselle.nth(1).check();
    await page.waitForTimeout(800);
    await controlla(page, `${tag} dati`);
    await foto("4-dati");
    // Misurazioni (in locale finiscono in window.__eventiProva, mai a Google): add_to_cart e begin_checkout, non in prova.
    const eventi = await page.evaluate(() => (window.__eventiProva ?? []).map((e) => e.nome));
    esiti.push(`${tag} misurazioni prima del pagamento: ${eventi.join(", ") || "nessuna"}`);
    if (!prova && (!eventi.includes("add_to_cart") || !eventi.includes("begin_checkout")))
      problemi.push(`${tag}: mancano add_to_cart o begin_checkout (${eventi.join(",")})`);
    if (prova && eventi.length) problemi.push(`${tag}: misurazioni in una prenotazione di prova`);
    await page.locator("form button[type=submit]").click();
    await page.waitForURL(/stripe-finto/).catch(async (e) => {
      await foto("4-dati-dopo-invio");
      const testo = await page.locator(".avviso-riga--errore, .campo__errore").allTextContents();
      throw new Error(`${tag}: il pagamento non si apre (${testo.join(" | ") || e.message})`);
    });
    await page.click("#paga");
    await page.waitForURL(/\/prenotazione\/esito/);
    await page.waitForSelector("[data-testid=booking-code]", { timeout: 30_000 });
    const codice = await page.locator("[data-testid=booking-code]").textContent();
    const url = page.url();
    // (18/12/2026) Conferma completa in una pagina: la scheda del noleggio arriva con una seconda lettura.
    await page.waitForSelector("[data-testid=conferma-completa]", { timeout: 30_000 });
    const totaleScheda = (await page.locator("[data-testid=conferma-completa] .totale strong").innerText()).replace(/\s/g, "");
    const blocco = (await (await fetch(`${FINTO}/__prova/stato`)).json()).bookings.length;
    esiti.push(`${tag} conferma completa: totale ${totaleScheda} · check-in ${await page.locator('[data-testid=conferma-completa] a[href*="/checkin/"]').count()} · prenotazioni ${blocco}`);
    if (!/\d/.test(totaleScheda)) problemi.push(`${tag}: conferma completa senza totale`);
    if (prova && (await page.locator('[data-testid=conferma-completa] a[href*="/checkin/"]').count()) !== 0) problemi.push(`${tag}: check-in proposto a una prenotazione di prova`);
    if ((await page.locator("[data-testid=conferma-completa] h2").count()) !== 2) problemi.push(`${tag}: conferma completa senza le sue sezioni`);
    await controlla(page, `${tag} esito`);
    await foto("5-esito");
    // purchase una volta sola: si ricarica l'esito e non deve ripartire.
    const acquisti = async () => page.evaluate(() => (window.__eventiProva ?? []).filter((e) => e.nome === "purchase").length);
    const primo = await acquisti();
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector("[data-testid=booking-code]");
    const dopo = await acquisti();
    esiti.push(`${tag} purchase: ${primo} all'esito, ${dopo} dopo il ricaricamento`);
    if ((prova ? 0 : 1) !== primo || dopo !== 0) problemi.push(`${tag}: purchase ${primo}/${dopo}`);
    const nastro = await page.locator(".nastro-prenotazione-prova").count();
    esiti.push(`${tag} percorso: codice ${codice} · esito in ${new URL(url).pathname} · nastro di prova ${nastro ? "sì" : "no"}`);
    if (prova && (!/^PROVA-/.test(codice ?? "") || !nastro)) problemi.push(`${tag}: prenotazione di prova senza PROVA- o senza nastro`);
    if (lingua !== "it" && !new URL(url).pathname.startsWith(`/${lingua}/`)) problemi.push(`${tag}: esito non nella lingua del percorso (${url})`);
    const stato = await (await fetch(`${FINTO}/__prova/stato`)).json();
    const corpo = stato.bookings.at(-1)?.body ?? {};
    esiti.push(`${tag} inviato al gestionale: lang=${corpo.lang} extra=${JSON.stringify(corpo.extras)} protezione=${corpo.insurancePackageId ? "sì" : "no"} nascita=${corpo.driverBirthDate} turnstile=${corpo.turnstileToken ? "sì" : "no"}`);
    if (corpo.lang !== lingua) problemi.push(`${tag}: lang inviata ${corpo.lang}`);

    // Pagina della prenotazione (link di gestione).
    await page.locator(".esito__azioni a").first().click();
    // Anche l'esito ora ha la scheda del noleggio: si aspetta davvero la pagina della prenotazione.
    await page.waitForURL(/\/prenotazione\/(?!esito)[^/?]+\?t=/);
    await page.waitForSelector(".riepilogo__auto");
    await controlla(page, `${tag} gestisci`);
    await foto("6-prenotazione");

    // Errori: pagamento di prova con chiave sandbox su pagamenti veri (503) e preavviso (too_soon dal gestionale).
    await finto({ siteTest: false, errori: { "/bookings": ["sandbox_live_payments", 503] } });
    await new Promise((r) => setTimeout(r, 1_500));
    await page.goto(`${SITE}${pref(lingua)}/prenota/dati?${ricerca}&cat=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, { waitUntil: "networkidle" });
    await page.fill("input[autocomplete=given-name]", "Ada");
    await page.fill("input[autocomplete=family-name]", "Prova");
    await page.fill("input[autocomplete=email]", "ada.prova@example.test");
    await page.fill("input[autocomplete=tel]", "+39 000 000 0000");
    await page.fill("input[autocomplete=bday]", "1990-05-05");
    await page.locator(".consenso input").nth(0).check();
    await page.locator(".consenso input").nth(1).check();
    await page.waitForSelector(".totale strong");
    await page.locator("form button[type=submit]").click();
    await page.waitForSelector(".avviso-riga--errore");
    await foto("7-errore-pagamento");
    // Motivo con il codice della 1.0.267: l'età minima, nella lingua della pagina.
    await finto({ errori: {}, motivo: "Età minima 23 anni", motivoCodice: ["driver_age_category", 23] });
    await page.goto(`${SITE}${pref(lingua)}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
    const perEta = (await page.locator(".auto--esaurita .auto__motivo").first().textContent())?.trim() ?? "";
    if (!perEta.includes("23") || (lingua !== "it" && /Età minima/.test(perEta))) problemi.push(`${tag} auto: motivo dell'età «${perEta}»`);
    await finto({ errori: { "/search": ["too_soon", 422] } });
    await page.goto(`${SITE}${pref(lingua)}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
    await page.waitForSelector(".avviso-riga--errore");
    await foto("8-errore-preavviso");
    await finto({ errori: {} });
    if (errori.length) problemi.push(`${tag} errori nella pagina: ${[...new Set(errori)].join(" | ").slice(0, 600)}`);
    await ctx.close();
  }
}

// Turnstile con la chiave di prova pubblica di Cloudflare (passa sempre): riquadro e gettone arrivano al gestionale.
try {
  await azzera();
  await finto({ turnstile: "1x00000000000000000000AA" });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "it",
    timezoneId: "Europe/Rome",
    extraHTTPHeaders: { "x-forwarded-for": "10.9.9.9" },
  });
  const page = await ctx.newPage();
  await new Promise((r) => setTimeout(r, 1_500)); // catalogo in memoria del sito in locale: un secondo
  await page.goto(`${SITE}/prenota/dati?${ricerca}&cat=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, { waitUntil: "load" });
  // Il riquadro di Cloudflare sta in uno shadow DOM: si aspetta che il contenitore abbia preso spazio.
  await page.waitForFunction(() => (document.querySelector("[data-testid=turnstile]")?.getBoundingClientRect().height ?? 0) > 30, null, { timeout: 20_000 });
  await page.fill("input[autocomplete=given-name]", "Ada");
  await page.fill("input[autocomplete=family-name]", "Prova");
  await page.fill("input[autocomplete=email]", "ada.prova@example.test");
  await page.fill("input[autocomplete=tel]", "+39 000 000 0000");
  await page.fill("input[autocomplete=bday]", "1990-05-05");
  await page.locator(".consenso input").nth(0).check();
  await page.locator(".consenso input").nth(1).check();
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(out, "it-1440-turnstile.png"), fullPage: true });
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/stripe-finto/, { timeout: 20_000 });
  const stato = await (await fetch(`${FINTO}/__prova/stato`)).json();
  esiti.push(`Turnstile: riquadro mostrato, gettone inviato al gestionale = ${stato.bookings.at(-1)?.body?.turnstileToken ? "sì" : "no"}`);
  await ctx.close();
} catch (e) {
  esiti.push(`Turnstile: prova non riuscita (${e.message.split("\n")[0]})`);
} finally {
  await finto({ turnstile: null });
}

await browser.close();
console.log(esiti.join("\n"));
console.log(problemi.length ? `\nPROBLEMI:\n${problemi.join("\n")}` : "\nNessun problema trovato.");
process.exit(problemi.length ? 1 : 0);
