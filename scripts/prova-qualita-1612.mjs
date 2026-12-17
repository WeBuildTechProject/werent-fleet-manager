// Prova nel browser delle correzioni del controllo di qualità del 16/12/2026, con il gestionale finto e il sito in locale
// (come prova-percorso.mjs). Dati inventati, nulla viene pubblicato.
//   PLAYWRIGHT=<cartella di playwright> node scripts/prova-qualita-1612.mjs <cartella delle schermate> [lingue] [larghezze]
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const FINTO = process.env.FINTO_URL ?? "http://localhost:8099";
const out = path.resolve(process.argv[2] ?? "prove-locali/qualita-1612");
const LINGUE = (process.argv[3] ?? "it,en,ar,zh").split(",");
const LARGHEZZE = (process.argv[4] ?? "1440,390").split(",").map(Number);
mkdirSync(out, { recursive: true });
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const finto = (body) => fetch(`${FINTO}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const pref = (l) => (l === "it" ? "" : `/${l}`);
const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const D = giorno(20);
const ricerca = `da=CAG&dal=${D}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00`;
const CAT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const esiti = [];
const problemi = [];
function atteso(cond, testo) {
  (cond ? esiti : problemi).push(testo);
  console.log(`${cond ? "ok  " : "NO  "}  ${testo}`);
}
// Il Worker e il server tengono /config in memoria per 60 secondi.
const scadaConfig = () => new Promise((r) => setTimeout(r, 61_000));

await finto({ sedi: null, errori: {}, online: true });
await scadaConfig();
const browser = await chromium.launch();

// 1. Cambio lingua: parametri tenuti al clic, mai scritti nei collegamenti della pagina.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
  const conQuery = await page.locator("a.lingue__voce").evaluateAll((a) => a.filter((x) => x.getAttribute("href")?.includes("?")).length);
  atteso(conQuery === 0, "cambio lingua: nessun parametro negli href delle lingue");
  await page.locator(".lingue--testata .lingue__pulsante").click();
  await page.locator('.lingue--testata a.lingue__voce[hreflang="en"]').click();
  await page.waitForURL(/\/en\/prenota\/auto\?/, { timeout: 20_000 });
  atteso(page.url().includes(`da=CAG`) && page.url().includes(`dal=${D}`), `cambio lingua: sede e date tenute (${page.url().replace(SITE, "")})`);
  const gettone = "gettone-di-prova-0123456789";
  await page.goto(`${SITE}/prenotazione/esito?h=00000000-0000-4000-8000-000000000000&t=${gettone}`, { waitUntil: "networkidle" });
  const html = await page.content();
  const nelleAttribuzioni = (html.match(new RegExp(`(href|src|content)="[^"]*${gettone}`, "g")) ?? []).length;
  atteso(nelleAttribuzioni === 0, `esito: il gettone non è in nessun href/src/content (${nelleAttribuzioni})`);
  await page.locator(".lingue--testata .lingue__pulsante").click();
  await page.locator('.lingue--testata a.lingue__voce[hreflang="de"]').click();
  await page.waitForURL(/\/de\/prenotazione\/esito\?/, { timeout: 20_000 });
  atteso(page.url().includes(`t=${gettone}`), "esito: cambiando lingua il link resta valido");
  await ctx.close();
}

// 2. «Riconsegna in un'altra sede» senza sede.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: "networkidle" });
  const form = page.locator("form.ricerca").first();
  await form.locator('select[name="da"]').selectOption("CAG");
  await form.locator(".ricerca__sotto input[type=checkbox]").check();
  await form.locator("button[type=submit]").click();
  await page.waitForTimeout(500);
  atteso((await form.locator(".ricerca__errore[role=alert]").innerText()).includes("Scegli dove riconsegni"), "altra sede senza sede: la ricerca si ferma con il motivo");
  atteso(new URL(page.url()).pathname === "/", "altra sede senza sede: si resta nella pagina");
  atteso((await form.locator('select[name="a"]').getAttribute("aria-invalid")) === "true", "altra sede senza sede: campo segnato");
  await page.screenshot({ path: path.join(out, "altra-sede-it-1440.png") });
  // Noleggio in giornata: la data di riconsegna resta quella scelta.
  await page.goto(`${SITE}/`, { waitUntil: "networkidle" });
  await form.locator('select[name="da"]').selectOption("CAG");
  await form.locator('input[name="dal"]').fill(D);
  await form.locator('input[name="al"]').fill(D);
  await form.locator('select[name="oraDal"]').selectOption("09:00");
  await form.locator('select[name="oraAl"]').selectOption("18:00");
  await page.waitForTimeout(300);
  atteso((await form.locator('input[name="al"]').inputValue()) === D, "in giornata: la data di riconsegna non salta");
  await form.locator("button[type=submit]").click();
  await page.waitForURL(/\/prenota\/auto\?/, { timeout: 20_000 });
  atteso(page.url().includes(`al=${D}`), "in giornata: la ricerca parte con la riconsegna lo stesso giorno");
  await page.locator(".elenco-auto li, .vuoto, .avviso-riga--errore").first().waitFor({ timeout: 20_000 });
  atteso((await page.locator(".avviso-riga--errore").count()) === 0, "in giornata: il gestionale finto risponde senza errori");
  await page.screenshot({ path: path.join(out, "in-giornata-it-1440.png") });
  await ctx.close();
}

// 3. Pagamento, età, errori dei campi: in ogni lingua e larghezza.
for (const l of LINGUE)
  for (const w of LARGHEZZE) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 600 });
    const page = await ctx.newPage();
    await page.goto(`${SITE}${pref(l)}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
    await page.locator(".elenco-auto li").first().waitFor({ timeout: 20_000 });
    atteso((await page.locator(".nota-eta").first().innerText()).length > 20, `${l} ${w}: età e supplemento sopra le auto`);
    await page.screenshot({ path: path.join(out, `auto-${l}-${w}.png`) });
    await page.goto(`${SITE}${pref(l)}/prenota/dati?${ricerca}&cat=${CAT}`, { waitUntil: "networkidle" });
    await page.locator("form .pagamenti").waitFor({ timeout: 20_000 });
    const frasi = await page.locator(".condizioni-pagamento p").allInnerTexts();
    atteso(frasi.length >= 2 && frasi.some((f) => f.includes("48")), `${l} ${w}: condizioni di annullo (48 ore) sopra il bottone (${frasi.length} frasi)`);
    atteso((await page.locator("form .pagamenti div").count()) >= 2, `${l} ${w}: cauzione nel blocco Pagamento`);
    await page.locator(".condizioni-pagamento").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(out, `pagamento-${l}-${w}.png`) });
    await page.locator("form button[type=submit]").last().click();
    await page.waitForTimeout(400);
    const fuoco = await page.evaluate(() => document.activeElement?.id ?? "");
    atteso(fuoco.endsWith("-firstName"), `${l} ${w}: fuoco sul primo campo sbagliato (${fuoco})`);
    const sotto = await page.locator(".campo__errore[id$='-errore']").count();
    atteso(sotto >= 4, `${l} ${w}: testo sotto i campi sbagliati (${sotto})`);
    const collegato = await page.locator(`#${fuoco.replace(/:/g, "\\:")}`).getAttribute("aria-describedby");
    atteso(Boolean(collegato?.includes("-errore")), `${l} ${w}: errore collegato al campo`);
    await page.screenshot({ path: path.join(out, `errori-${l}-${w}.png`), fullPage: true });
    await ctx.close();
  }

// 4. Gestionale che non risponde alla ricerca: «Riprova».
{
  await finto({ errori: { "/search": ["spento", 503] } });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/prenota/auto?da=CAG&dal=${giorno(30)}&oraDal=11:00&al=${giorno(33)}&oraAl=11:00`, { waitUntil: "networkidle" });
  const riprova = page.locator(".avviso-riga--errore button");
  await riprova.waitFor({ timeout: 30_000 });
  await page.screenshot({ path: path.join(out, "riprova-it-390.png") });
  await finto({ errori: {} });
  await riprova.click();
  await page.locator(".elenco-auto li").first().waitFor({ timeout: 30_000 });
  atteso(true, "ricerca non riuscita: «Riprova» riporta l'elenco");
  await ctx.close();
}

// 5. Sede chiusa e fuori orario (sedi cambiate nel gestionale finto).
{
  const chiuso = giorno(21);
  const ore = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAt: "08:00", closesAt: "20:00" }));
  await finto({ sedi: { CAG: { closedDays: [chiuso] }, LIN: { afterHoursAvailable: true, afterHoursFeeCents: 3000, pickupHours: ore, returnHours: ore } } });
  await scadaConfig();
  for (const l of LINGUE) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${SITE}${pref(l)}/`, { waitUntil: "networkidle" });
    const form = page.locator("form.ricerca").first();
    await form.locator('select[name="da"]').selectOption("CAG");
    await form.locator('input[name="dal"]').fill(chiuso);
    await page.waitForTimeout(300);
    atteso((await form.locator(".ricerca__errore").count()) === 1, `${l}: sede chiusa detta subito sotto le date`);
    await page.screenshot({ path: path.join(out, `chiusa-${l}-1440.png`) });
    await form.locator("button[type=submit]").click();
    await page.waitForTimeout(500);
    atteso(!page.url().includes("/prenota/"), `${l}: sede chiusa, la ricerca non parte`);
    await form.locator('select[name="da"]').selectOption("LIN");
    await form.locator('input[name="dal"]').fill(D);
    await page.waitForTimeout(300);
    const gruppi = await form.locator('select[name="oraDal"] optgroup').evaluateAll((g) => g.map((x) => x.getAttribute("label")));
    atteso(gruppi.length === 2 && /30/.test(gruppi[1] ?? ""), `${l}: ore divise, fuori orario con il supplemento (${gruppi.join(" / ")})`);
    await ctx.close();
  }
  await finto({ sedi: null });
}

await browser.close();
console.log(problemi.length ? `PROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : `Nessun problema (${esiti.length} controlli)`);
process.exit(problemi.length ? 1 : 0);
