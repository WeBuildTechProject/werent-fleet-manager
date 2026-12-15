// Prova nel browser del centro aiuto, delle pagine legali, di Gestisci prenotazione e del banner dei cookie (pacchetti
// P6 e P7) con il gestionale finto. Nulla viene pubblicato, dati inventati.
//   1) node scripts/gestionale-finto.mjs
//   2) WERENT_API_URL=http://localhost:8099 WERENT_API_KEY=wr_prova_chiave-finta VITE_BOOKING_ENGINE=werent npx vite dev
//   3) PLAYWRIGHT=<cartella di playwright> node scripts/prova-aiuto.mjs <cartella delle schermate> [lingue] [larghezze]
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const FINTO = process.env.FINTO_URL ?? "http://localhost:8099";
const out = path.resolve(process.argv[2] ?? "prove-locali/p7");
const LINGUE = (process.argv[3] ?? "it,en,ar").split(",");
const LARGHEZZE = (process.argv[4] ?? "1440,390").split(",").map(Number);
mkdirSync(out, { recursive: true });
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const finto = (body) => fetch(`${FINTO}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const azzera = () => fetch(`${FINTO}/__prova/azzera`, { method: "POST" });
const stato = () => fetch(`${FINTO}/__prova/stato`).then((r) => r.json());
const pref = (l) => (l === "it" ? "" : `/${l}`);
const PAGINE = ["/aiuto", "/aiuto/cat/pagamenti", "/aiuto/cauzione", "/aiuto/cancellazione", "/privacy-policy", "/cookie-policy", "/termini-e-condizioni", "/condizioni-generali", "/accessibilita", "/gestisci"];

const esiti = [];
const problemi = [];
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
    return {
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      h1: document.querySelectorAll("h1").length,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      campi: campi.length,
      senzaNome: senzaNome.map((c) => c.outerHTML.slice(0, 80)),
      doppi: [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))],
      largo: document.documentElement.scrollWidth > window.innerWidth + 1,
      cifre: [...document.querySelectorAll(".as-testo, .aiuto-risultati")].map((e) => e.textContent).join(" "),
      grezzi: /\{[a-z_]+\}|sito\.[a-z_]+\./.test(document.body.innerText),
    };
  });
  const p = [];
  if (r.h1 !== 1) p.push(`h1: ${r.h1}`);
  if (r.campi) p.push(`campi senza etichetta: ${r.campi}`);
  if (r.senzaNome.length) p.push(`senza nome: ${r.senzaNome.join(" ; ")}`);
  if (r.doppi.length) p.push(`id doppi: ${r.doppi.join(",")}`);
  if (r.largo) p.push("scorre in orizzontale");
  if (r.grezzi) p.push("segnaposto o chiavi non tradotte a vista");
  if (p.length) problemi.push(`${nome}: ${p.join(" | ")}`);
  return r;
}

/** Tab fino a un elemento e controllo che il fuoco si veda (contorno o ombra). */
async function fuocoVisibile(page, selettore, nome) {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const ok = await page.evaluate((s) => document.activeElement?.matches(s), selettore);
    if (ok) {
      const vis = await page.evaluate(() => {
        // Il campo di ricerca mostra il fuoco sul riquadro intorno (:focus-within).
        return [document.activeElement, document.activeElement.parentElement].some((el) => {
          const st = getComputedStyle(el);
          return (st.outlineStyle !== "none" && parseFloat(st.outlineWidth) > 0) || st.boxShadow !== "none";
        });
      });
      if (!vis) problemi.push(`${nome}: fuoco non visibile su ${selettore}`);
      return true;
    }
  }
  problemi.push(`${nome}: ${selettore} non raggiungibile con Tab`);
  return false;
}

await azzera();
for (const lingua of LINGUE) {
  for (const w of LARGHEZZE) {
    const tel = w < 700;
    const ctx = await browser.newContext({
      viewport: { width: w, height: tel ? 844 : 900 },
      locale: lingua,
      timezoneId: "Europe/Rome",
      extraHTTPHeaders: { "x-forwarded-for": `10.7.${LINGUE.indexOf(lingua)}.${w % 250}` },
      ...(tel ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
    });
    const page = await ctx.newPage();
    const errori = [];
    page.on("pageerror", (e) => errori.push(e.message));
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource|favicon|gtag|googletag|google-analytics/i.test(m.text()) && errori.push(m.text()));
    const foto = (nome, full = true) => page.screenshot({ path: path.join(out, `${lingua}-${w}-${nome}.png`), fullPage: full });
    const tag = `${lingua} ${w}`;

    // 1. Banner dei cookie alla prima visita, nella lingua della pagina; «Solo necessari» lo chiude.
    await page.goto(`${SITE}${pref(lingua)}/aiuto`, { waitUntil: "networkidle" });
    const banner = page.locator(".banner-cookie");
    if (!(await banner.isVisible())) problemi.push(`${tag}: banner dei cookie non visibile`);
    await foto("banner", false);
    if (tel === false) await fuocoVisibile(page, ".aiuto-cerca input", `${tag} /aiuto`);
    await banner.locator("button.btn--primario").first().click();
    if (await banner.isVisible()) problemi.push(`${tag}: banner ancora aperto dopo «Solo necessari»`);
    const consenso = await page.evaluate(() => localStorage.getItem("werent.consent"));
    if (!consenso || /"analytics":true/.test(consenso)) problemi.push(`${tag}: consenso salvato male: ${consenso}`);

    // 1b. Pulsante premuto prima che il codice arrivi: il banner sparisce subito, la scelta si salva all'avvio.
    for (const [scelta, atteso] of [["tutti", true], ["necessari", false]]) {
      await page.evaluate(() => localStorage.clear());
      let via;
      const fermo = new Promise((f) => (via = f));
      const codice = (u) => !/\.css$/.test(u.pathname) && /\.(js|mjs|ts|tsx)$|\/@|\/node_modules\//.test(u.pathname);
      const ferma = async (r) => {
        await fermo;
        await r.continue().catch(() => {});
      };
      await page.route(codice, ferma);
      await page.goto(`${SITE}${pref(lingua)}/aiuto`, { waitUntil: "commit" });
      await page.locator(`.banner-cookie--prima [data-scelta="${scelta}"]`).click();
      const prima = await page.evaluate(() => [document.querySelector(".banner-cookie")?.checkVisibility() ?? false, localStorage.getItem("werent.consent"), !!window.dataLayer]);
      via();
      await page.waitForFunction(() => localStorage.getItem("werent.consent"), null, { timeout: 30_000 }).catch(() => {});
      const dopo = JSON.parse((await page.evaluate(() => localStorage.getItem("werent.consent"))) ?? "null");
      await page.waitForTimeout(300);
      if (prima[0] || prima[1] || prima[2] || dopo?.analytics !== atteso || dopo?.marketing !== atteso || (await page.locator(".banner-cookie").count())) problemi.push(`${tag}: banner, «${scelta}» premuto presto: prima ${JSON.stringify(prima)}, dopo ${JSON.stringify(dopo)}`);
      await page.unroute(codice, ferma);
    }
    await page.evaluate(() => localStorage.setItem("werent.consent", JSON.stringify({ necessary: true, analytics: false, marketing: false })));

    // 2. Pagine.
    for (const v of PAGINE) {
      const res = await page.goto(`${SITE}${pref(lingua)}${v}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      const r = await controlla(page, `${tag} ${v}`);
      const privata = ["/privacy-policy", "/cookie-policy", "/gestisci"].includes(v);
      if (privata !== /noindex/.test(r.robots)) problemi.push(`${tag} ${v}: robots «${r.robots}»`);
      if (lingua === "ar" && r.dir !== "rtl") problemi.push(`${tag} ${v}: dir ${r.dir}`);
      if (res?.status() !== 200) problemi.push(`${tag} ${v}: HTTP ${res?.status()}`);
      await foto(v.slice(1).replace(/\//g, "-"));
      esiti.push(`${tag} ${v}: HTTP ${res?.status()} robots=${r.robots || "-"}`);
    }

    // 3. Ricerca mentre si scrive, poi nessun risultato.
    await page.goto(`${SITE}${pref(lingua)}/aiuto`, { waitUntil: "networkidle" });
    const parola = { it: "cauzione", en: "deposit", ar: "الوديعة" }[lingua] ?? "deposit";
    await page.fill(".aiuto-cerca input", parola);
    await page.waitForSelector(".aiuto-risultati a");
    const n = await page.locator(".aiuto-risultati a").count();
    esiti.push(`${tag} ricerca «${parola}»: ${n} risultati`);
    await foto("ricerca");
    await page.fill(".aiuto-cerca input", "zzzqqq");
    await page.waitForSelector(".aiuto-vuoto");
    await foto("ricerca-vuota", false);

    // 4. Cookie policy: «Preferenze cookie» riapre il banner.
    await page.goto(`${SITE}${pref(lingua)}/cookie-policy`, { waitUntil: "networkidle" });
    await page.locator(".piede__preferenze").click();
    if (!(await page.locator(".banner-cookie").isVisible())) problemi.push(`${tag}: «Preferenze cookie» non riapre il banner`);
    await page.locator(".banner-cookie button.btn--primario").first().click();

    // 5. Gestisci: campi vuoti → messaggio; poi numero ed email → risposta sempre uguale.
    await page.goto(`${SITE}${pref(lingua)}/gestisci`, { waitUntil: "networkidle" });
    await page.click(".gestisci__modulo button[type=submit]");
    if (!(await page.locator(".campo__errore").first().isVisible())) problemi.push(`${tag} /gestisci: nessun messaggio a campi vuoti`);
    await page.fill(".gestisci__modulo input[autocomplete=off]:not([name])", "wr-prova-0001");
    await page.fill(".gestisci__modulo input[type=email]", "persona@example.test");
    await page.click(".gestisci__modulo button[type=submit]");
    await page.waitForSelector(".gestisci__esito");
    await foto("gestisci-inviato", false);

    if (errori.length) problemi.push(`${tag}: errori nella console: ${[...new Set(errori)].join(" ; ").slice(0, 400)}`);
    await ctx.close();
  }
}

const s = await stato();
esiti.push(`ricerche arrivate al gestionale finto: ${s.ricerche.length} (${[...new Set(s.ricerche.map((r) => `${r.code}/${r.lang}`))].join(", ")})`);

// 6. Testo legale non disponibile nel gestionale: la pagina italiana usa il testo di riserva, senza errori.
await finto({ legali: false });
await new Promise((r) => setTimeout(r, 1_200));
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  for (const v of ["/privacy-policy", "/termini-e-condizioni"]) {
    const res = await page.goto(`${SITE}${v}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(9500);
    esiti.push(`riserva ${v}: HTTP ${res?.status()}, ${(await page.locator(".legale-testo, .legale").first().innerText()).length} caratteri`);
    await page.screenshot({ path: path.join(out, `riserva${v.replace(/\//g, "-")}.png`), fullPage: true });
  }
  await ctx.close();
}
await azzera();
await browser.close();
console.log(esiti.join("\n"));
console.log(problemi.length ? `\nPROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : "\nNessun problema.");
process.exit(problemi.length ? 1 : 0);
