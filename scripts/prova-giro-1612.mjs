// Ultimo giro sul sito del 16/12/2026, nel browser, con il gestionale finto e il sito in locale (come prova-percorso.mjs).
// Dati inventati, nulla viene pubblicato.
//   PLAYWRIGHT=<cartella di playwright> node scripts/prova-giro-1612.mjs <cartella delle schermate> [sezioni]
// Sezioni (tutte se non dette): eta, percorso, pagine, link, tastiera, axe.
//   eta       frase sull'età staccata dai filtri (it, ar; computer e telefono)
//   percorso  auto, protezione, dati e pagamento, esito, gestione in de, fr, es, pt, ru; prenotazione senza foto
//   pagine    pagine del sito in it ed en: errori in console, scorrimento laterale, testi tagliati
//   link      tutti gli indirizzi della mappa del sito e i link interni trovati nelle pagine, sul server locale
//   tastiera  avviso cookie, scelta lingua, menu del telefono, ricerca → auto → pagamento con la sola tastiera
//   axe       axe-core (se c'è, preso dalla cartella del gestionale in sola lettura) sulle pagine principali
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const FINTO = process.env.FINTO_URL ?? "http://localhost:8099";
const out = path.resolve(process.argv[2] ?? "prove-locali/giro-1612");
const SEZIONI = (process.argv[3] ?? "eta,percorso,pagine,link,tastiera,axe").split(",");
const AXE = path.resolve(process.env.AXE ?? "../werent-management-system/node_modules/axe-core/axe.min.js");
mkdirSync(out, { recursive: true });
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const finto = (body) => fetch(`${FINTO}/__prova/config`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const azzera = () => fetch(`${FINTO}/__prova/azzera`, { method: "POST" });
const pref = (l) => (l === "it" ? "" : `/${l}`);
const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const ricerca = `da=CAG&dal=${giorno(20)}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00`;
const esiti = [];
const problemi = [];
const note = [];
function atteso(cond, testo) {
  (cond ? esiti : problemi).push(testo);
  console.log(`${cond ? "ok  " : "NO  "}  ${testo}`);
}
const browser = await chromium.launch();
const consenso = (ctx) =>
  ctx.addInitScript(() => localStorage.setItem("werent.consent", JSON.stringify({ necessary: true, analytics: false, marketing: false, at: "2026-12-16T00:00:00Z", v: 1 })));
// Ogni contesto «arriva» da un indirizzo diverso (documentazione, RFC 5737): il sito limita le prenotazioni per indirizzo.
let ultimoIp = 0;
async function contesto(w, conConsenso = true, lingua = "it-IT") {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, isMobile: w < 600, hasTouch: w < 600, locale: lingua, extraHTTPHeaders: { "cf-connecting-ip": `198.51.100.${++ultimoIp}` } });
  if (conConsenso) await consenso(ctx);
  return ctx;
}

/** Scorrimento laterale, testi tagliati, elementi fuori dallo schermo, bottoni su più righe (questi ultimi solo da guardare). */
async function difetti(page, nome) {
  const r = await page.evaluate(() => {
    const desc = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""} «${(el.innerText || "").trim().slice(0, 40)}»`;
    const visibile = (el) => {
      const s = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      return s.visibility !== "hidden" && s.display !== "none" && b.width > 0 && b.height > 0 && !el.closest(".sr, [aria-hidden=true], .banner-cookie");
    };
    const conTesto = [...document.querySelectorAll("body *")].filter(
      (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && visibile(el),
    );
    // Bottoni con la scritta più larga del bottone: l'importo finisce fuori (russo a 390 px, 16/12/2026).
    const bottoniStretti = [...document.querySelectorAll("button, .btn")].filter((el) => visibile(el) && el.scrollWidth > el.clientWidth + 1);
    const tagliati = conTesto.filter((el) => {
      // Il nome della sede nella barra del percorso si accorcia apposta (c'è per intero nel riepilogo): da guardare.
      if (el.matches(".riass-ricerca strong")) return false;
      // Testo solo per i lettori di schermo (riquadro di 1 px, come «Ordina per» sul telefono): non è tagliato.
      if (el.clientWidth <= 1) return false;
      const s = getComputedStyle(el);
      const taglia = ["hidden", "clip"].includes(s.overflowX) || s.textOverflow === "ellipsis";
      return taglia && el.scrollWidth > el.clientWidth + 1;
    });
    const larghezza = document.documentElement.clientWidth;
    const fuori = conTesto.filter((el) => {
      const b = el.getBoundingClientRect();
      if (b.right <= larghezza + 1 && b.left >= -1) return false;
      // Dentro un contenitore che scorre di lato apposta (caroselli, schede): non è un difetto.
      for (let p = el.parentElement; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (["auto", "scroll", "hidden", "clip"].includes(s.overflowX) && p !== document.body && p !== document.documentElement) return false;
      }
      return true;
    });
    // Pulsanti della testata esclusi: hanno testo nascosto per i lettori di schermo e non vanno mai a capo.
    const aCapo = [...document.querySelectorAll("button, .btn")].filter((el) => {
      if (!visibile(el) || el.matches(".lingue__pulsante, .testata__menu")) return false;
      const s = getComputedStyle(el);
      const riga = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.3;
      const b = el.getBoundingClientRect();
      return b.height > riga * 2 + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom) - 2 && (el.innerText || "").trim().length > 0;
    });
    return {
      largo: document.documentElement.scrollWidth > window.innerWidth + 1,
      tagliati: [...bottoniStretti, ...tagliati].slice(0, 6).map(desc),
      sede: [...document.querySelectorAll(".riass-ricerca strong")].filter((el) => el.scrollWidth > el.clientWidth + 1).map(desc),
      fuori: fuori.slice(0, 6).map(desc),
      aCapo: aCapo.slice(0, 6).map(desc),
    };
  });
  atteso(!r.largo, `${nome}: niente scorrimento laterale`);
  atteso(r.tagliati.length === 0, `${nome}: nessun testo tagliato${r.tagliati.length ? ` (${r.tagliati.join("; ")})` : ""}`);
  atteso(r.fuori.length === 0, `${nome}: nessun testo fuori dallo schermo${r.fuori.length ? ` (${r.fuori.join("; ")})` : ""}`);
  if (r.sede.length) note.push(`${nome}: nome della sede accorciato nella barra: ${r.sede.join("; ")}`);
  if (r.aCapo.length) note.push(`${nome}: bottoni su più righe, da guardare: ${r.aCapo.join("; ")}`);
}

/* ------------------------------------------------------------------ 1. età */
if (SEZIONI.includes("eta"))
  for (const l of ["it", "ar"])
    for (const w of [1440, 390]) {
      const ctx = await contesto(w);
      const page = await ctx.newPage();
      await page.goto(`${SITE}${pref(l)}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
      await page.locator(".elenco-auto li").first().waitFor({ timeout: 30_000 });
      const spazio = await page.evaluate(() => document.querySelector(".filtri").getBoundingClientRect().top - [...document.querySelectorAll(".nota-eta")].find((e) => e.offsetParent).getBoundingClientRect().bottom);
      atteso(spazio >= (w < 600 ? 4 : 16), `età ${l} ${w}: ${Math.round(spazio)} px tra la frase e i filtri`);
      await page.locator(".nota-eta:visible").scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(out, `eta-${l}-${w}.png`) });
      await ctx.close();
    }

/* ------------------------------------------------------------------ 1b. pulsante WhatsApp, filtro e riga dell'età (17/12/2026) */
if (SEZIONI.includes("eta"))
  for (const w of [1440, 390, 320]) {
    const ctx = await contesto(w);
    const page = await ctx.newPage();
    const wa = page.getByRole("link", { name: /^WhatsApp / }).and(page.locator(".wa-fisso"));
    const href = async (u) => {
      await page.goto(`${SITE}${u}`, { waitUntil: "networkidle" });
      const b = page.locator(".banner-cookie .btn--primario").first();
      if (await b.isVisible().catch(() => false)) await b.click();
      await page.waitForTimeout(400);
      return (await wa.count()) ? await wa.getAttribute("href") : null;
    };
    const lin = await href(`/prenota/auto?${ricerca.replace(/da=[A-Z]{3}/, "da=LIN")}`);
    const cag = await href(`/prenota/auto?${ricerca.replace(/da=[A-Z]{3}/, "da=CAG")}`);
    atteso(Boolean(lin) && Boolean(cag) && lin !== cag, `WhatsApp ${w}: nome letto «WhatsApp …» e numero diverso per Linate ed Elmas`);
    atteso(await wa.isVisible(), `WhatsApp ${w}: visibile sull'elenco`);
    const righe = await page.evaluate(() => [...document.querySelectorAll(".filtri > *")].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2)));
    atteso(Math.max(...righe) - Math.min(...righe) < 12, `filtri ${w}: una riga sola`);
    if (w < 600) atteso(/\d+–\d+/.test(await page.locator(".nota-eta--stretta summary").innerText()), `età ${w}: limiti scritti nella riga chiusa`);
    const n = await page.locator(".elenco-auto .auto").count();
    const auto = page.locator(".filtri .chip");
    if (await auto.count()) {
      await auto.click();
      const meno = await page.locator(".elenco-auto .auto").count();
      await auto.click();
      atteso(meno < n && (await page.locator(".elenco-auto .auto").count()) === n, `filtro ${w}: «Automatico» si accende e si spegne`);
    }
    await page.locator(".piede").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(600);
    atteso(!(await wa.isVisible()), `WhatsApp ${w}: via sul piè`);
    atteso((await href("/gestisci")) === null, `WhatsApp ${w}: assente in «Gestisci prenotazione»`);
    await ctx.close();
  }

/* ------------------------------------------------------------------ 2. percorso in de, fr, es, pt, ru */
if (SEZIONI.includes("percorso"))
  for (const l of ["de", "fr", "es", "pt", "ru"])
    for (const w of [1440, 390]) {
      const tag = `${l} ${w}`;
      await azzera();
      const ctx = await contesto(w);
      const page = await ctx.newPage();
      const errori = [];
      page.on("pageerror", (e) => errori.push(e.message));
      const foto = (n) => page.screenshot({ path: path.join(out, `percorso-${n}-${l}-${w}.png`), fullPage: true });
      try {
        await page.goto(`${SITE}${pref(l)}/`, { waitUntil: "networkidle" });
        await page.selectOption(".ricerca select[name=da]", "CAG");
        await page.fill(".ricerca input[name=dal]", giorno(20));
        await page.fill(".ricerca input[name=al]", giorno(23));
        await page.click(".ricerca__invia");
        await page.waitForURL(/\/prenota\/auto/);
        await page.waitForSelector(".auto__prezzo button");
        await difetti(page, `${tag} auto`);
        await foto("1-auto");
        await page.locator(".auto__prezzo button").first().click();
        await page.locator('[data-testid="auto-continua"]').first().click();
        await page.waitForURL(/\/prenota\/protezione/);
        await page.waitForSelector(".prot");
        await page.waitForSelector(".totale strong");
        await difetti(page, `${tag} protezione`);
        await foto("2-protezione");
        await page.locator(".prot").nth(1).click();
        await page.locator(".azioni-passo .btn").click();
        await page.waitForURL(/\/prenota\/extra/);
        await page.waitForSelector(".extra-riga");
        await page.locator(".azioni-passo .btn").click();
        await page.waitForURL(/\/prenota\/dati/);
        await page.waitForSelector("form .blocco");
        await page.fill("input[autocomplete=given-name]", "Ada");
        await page.fill("input[autocomplete=family-name]", "Prova");
        await page.fill("input[autocomplete=email]", "ada.prova@example.test");
        await page.fill("input[autocomplete=tel]", "+39 000 000 0000");
        await page.fill("input[autocomplete=bday]", "1990-05-05");
        const caselle = page.locator(".consenso input");
        await caselle.nth(0).check();
        await caselle.nth(1).check();
        await page.waitForTimeout(800);
        await difetti(page, `${tag} dati e pagamento`);
        await foto("3-dati");
        await page.locator(".condizioni-pagamento").scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(out, `percorso-3-pagamento-${l}-${w}.png`) });
        await page.locator("form button[type=submit]").last().click();
        await page.waitForURL(/stripe-finto/, { timeout: 30_000 });
        await page.click("#paga");
        await page.waitForURL(/\/prenotazione\/esito/);
        await page.waitForSelector("[data-testid=booking-code]", { timeout: 30_000 });
        await difetti(page, `${tag} esito`);
        await foto("4-esito");
        await page.locator(".esito__azioni a").first().click();
        // (18/12/2026) Anche l'esito ora ha la scheda del noleggio: si aspetta davvero la pagina della prenotazione.
        await page.waitForURL(/\/prenotazione\/(?!esito)[^/?]+\?t=/);
        await page.waitForSelector(".riepilogo__auto");
        await difetti(page, `${tag} gestione`);
        atteso((await page.locator(".riepilogo__auto img").count()) === 1, `${tag} gestione: foto della categoria conosciuta`);
        await foto("5-gestione");
        // Categoria che il sito non conosce: niente foto di ripiego, la riga resta in ordine.
        await finto({ categoriaNuova: true });
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForSelector(".riepilogo__auto");
        atteso((await page.locator(".riepilogo__auto img").count()) === 0, `${tag} gestione: nessuna foto per una categoria nuova`);
        await difetti(page, `${tag} gestione senza foto`);
        await page.screenshot({ path: path.join(out, `percorso-6-senza-foto-${l}-${w}.png`) });
      } catch (e) {
        problemi.push(`${tag}: percorso interrotto in ${page.url().replace(SITE, "")}: ${e.message.split("\n")[0]}`);
        await foto("interrotto").catch(() => {});
      }
      atteso(errori.length === 0, `${tag}: nessun errore nella pagina${errori.length ? ` (${errori.join(" | ")})` : ""}`);
      await ctx.close();
    }

/* ------------------------------------------------------------------ 3. pagine e 4. link */
const PAGINE = ["/furgoni", "/mensile", "/aziende", "/partner", "/contatti", "/lavora-con-noi", "/sedi", "/sedi/cag", "/aiuto", "/termini-e-condizioni", "/privacy-policy", "/cookie-policy", "/accessibilita", "/pagina-che-non-esiste-prova"];
const linkTrovati = new Set();
if (SEZIONI.includes("pagine")) {
  await azzera();
  for (const l of ["it", "en"])
    for (const w of [1440, 390]) {
      const ctx = await contesto(w);
      for (const p of PAGINE) {
        const page = await ctx.newPage();
        const console_ = [];
        page.on("console", (m) => m.type() === "error" && console_.push(m.text().slice(0, 160)));
        page.on("pageerror", (e) => console_.push(e.message.slice(0, 160)));
        const res = await page.goto(`${SITE}${pref(l)}${p}`, { waitUntil: "networkidle" });
        const nome = `${l} ${w} ${p}`;
        const atteso404 = p.includes("non-esiste");
        atteso(atteso404 ? res.status() === 404 : res.status() === 200, `${nome}: HTTP ${res.status()}`);
        // Le risorse mancanti di una pagina inesistente sono il 404 stesso: il resto deve essere pulito.
        const veri = console_.filter((x) => !(atteso404 && /404/.test(x)));
        atteso(veri.length === 0, `${nome}: console pulita${veri.length ? ` (${veri.join(" | ")})` : ""}`);
        await difetti(page, nome);
        // La pagina inesistente porta nelle altre lingue la stessa pagina inesistente: i suoi link non contano.
        if (!atteso404)
          for (const h of await page.locator("a[href^='/']").evaluateAll((a) => a.map((x) => x.getAttribute("href"))))
            linkTrovati.add(h.split("#")[0]);
        await page.screenshot({ path: path.join(out, `pagina${p.replace(/\//g, "-")}-${l}-${w}.png`), fullPage: true });
        await page.close();
      }
      await ctx.close();
    }
}
if (SEZIONI.includes("link")) {
  const mappa = await (await fetch(`${SITE}/sitemap.xml`)).text();
  const daMappa = [...mappa.matchAll(/(?:<loc>|href=")(https:\/\/www\.werentsrl\.com[^<"]*)/g)].map((m) => new URL(m[1]).pathname + new URL(m[1]).search);
  const tutti = [...new Set([...daMappa, ...linkTrovati])].filter((h) => h && !h.startsWith("//"));
  const rotti = [];
  const coda = [...tutti];
  const lavora = async () => {
    for (let h = coda.shift(); h !== undefined; h = coda.shift()) {
      const r = await fetch(SITE + h, { redirect: "follow" }).catch((e) => ({ status: `errore ${e.message}` }));
      if (typeof r.status !== "number" || r.status >= 400) rotti.push(`${h} → ${r.status}`);
    }
  };
  await Promise.all([1, 2, 3, 4].map(lavora));
  atteso(rotti.length === 0, `link: ${tutti.length} indirizzi (${new Set(daMappa).size} dalla mappa del sito, ${linkTrovati.size} dalle pagine)${rotti.length ? `, rotti: ${rotti.join("; ")}` : ", nessuno rotto"}`);
}

/* ------------------------------------------------------------------ 5. tastiera */
/** Tab finché il fuoco arriva su un elemento che soddisfa la condizione; dice quanti Tab e se il fuoco si vedeva sempre. */
async function tabFino(page, selettore, max = 120) {
  const senzaSegno = [];
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate((sel) => {
      const el = document.activeElement;
      if (!el || el === document.body) return { arrivato: false, segno: true, desc: "body" };
      const s = getComputedStyle(el);
      // I campi della ricerca e del centro aiuto mostrano l'anello sul riquadro che li contiene (:focus-within).
      const riquadro = el.closest(".campo-r, .aiuto-cerca, .centro-aiuto__cerca");
      const segno = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" || (riquadro && getComputedStyle(riquadro).boxShadow !== "none");
      return { arrivato: el.matches(sel), segno, desc: `${el.tagName.toLowerCase()} «${(el.innerText || el.getAttribute("aria-label") || el.name || "").trim().slice(0, 30)}»` };
    }, selettore);
    if (!r.segno) senzaSegno.push(r.desc);
    if (r.arrivato) return { tab: i, senzaSegno };
  }
  return { tab: null, senzaSegno };
}
if (SEZIONI.includes("tastiera")) {
  // Avviso cookie: primo nella pagina per chi usa la tastiera? Si arriva ai bottoni e si chiude con Invio.
  {
    const ctx = await contesto(1440, false);
    const page = await ctx.newPage();
    await page.goto(`${SITE}/`, { waitUntil: "networkidle" });
    const r = await tabFino(page, ".banner-cookie button[data-scelta=necessari]");
    atteso(r.tab !== null && r.tab <= 8, `tastiera, avviso cookie: «Solo necessari» raggiunto con ${r.tab} Tab`);
    atteso(r.senzaSegno.length === 0, `tastiera, avviso cookie: fuoco sempre visibile${r.senzaSegno.length ? ` (senza: ${[...new Set(r.senzaSegno)].join("; ")})` : ""}`);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    atteso((await page.locator(".banner-cookie").count()) === 0, "tastiera, avviso cookie: Invio lo chiude");
    await ctx.close();
  }
  // Scelta lingua.
  {
    const ctx = await contesto(1440);
    const page = await ctx.newPage();
    await page.goto(`${SITE}/prenota/auto?${ricerca}`, { waitUntil: "networkidle" });
    const r = await tabFino(page, ".lingue--testata .lingue__pulsante");
    atteso(r.tab !== null, `tastiera, lingua: pulsante raggiunto con ${r.tab} Tab`);
    await page.keyboard.press("Enter");
    const v = await tabFino(page, '.lingue--testata a.lingue__voce[hreflang="en"]', 15);
    atteso(v.tab !== null, `tastiera, lingua: English raggiunto con ${v.tab} Tab`);
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/en\/prenota\/auto\?da=CAG/, { timeout: 20_000 }).catch(() => {});
    atteso(/\/en\/prenota\/auto\?da=CAG/.test(page.url()), `tastiera, lingua: Invio cambia lingua e tiene la ricerca (${page.url().replace(SITE, "")})`);
    await page.keyboard.press("Tab");
    await ctx.close();
  }
  // Menu del telefono: si apre, il fuoco resta dentro, Esc lo chiude e il fuoco torna sul pulsante.
  {
    const ctx = await contesto(390);
    const page = await ctx.newPage();
    await page.goto(`${SITE}/`, { waitUntil: "networkidle" });
    const r = await tabFino(page, ".testata__menu");
    atteso(r.tab !== null, `tastiera, menu del telefono: pulsante raggiunto con ${r.tab} Tab`);
    await page.keyboard.press("Enter");
    await page.locator("#cassetto").waitFor({ timeout: 10_000 });
    let fuori = 0;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      if (!(await page.evaluate(() => Boolean(document.activeElement?.closest("#cassetto"))))) fuori++;
    }
    atteso(fuori === 0, `tastiera, menu del telefono: il fuoco resta nel menu (${fuori} volte fuori su 40)`);
    await page.screenshot({ path: path.join(out, "tastiera-menu-390.png") });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    const torna = await page.evaluate(() => document.activeElement?.classList.contains("testata__menu"));
    atteso((await page.locator("#cassetto").count()) === 0 && torna, "tastiera, menu del telefono: Esc chiude e il fuoco torna su Menu");
    await ctx.close();
  }
  // Ricerca → auto → protezione → extra → dati → pagamento, solo tastiera.
  for (const w of [1440, 390]) {
    await azzera();
    const ctx = await contesto(w);
    const page = await ctx.newPage();
    const segni = [];
    const passo = async (sel, testo, max) => {
      const r = await tabFino(page, sel, max);
      segni.push(...r.senzaSegno);
      if (r.tab === null) throw new Error(`${testo}: non raggiunto con il Tab`);
      return r.tab;
    };
    try {
      await page.goto(`${SITE}/`, { waitUntil: "networkidle" });
      await passo(".ricerca select[name=da]", "sede");
      for (let i = 0; i < 5 && (await page.locator(".ricerca select[name=da]").inputValue()) !== "CAG"; i++) await page.keyboard.press("ArrowDown");
      await passo(".ricerca__invia", "Mostra le auto", 30);
      await page.keyboard.press("Enter");
      await page.waitForURL(/\/prenota\/auto/, { timeout: 20_000 });
      await page.waitForSelector(".auto__prezzo button");
      await passo(".auto__prezzo button", "Scegli");
      await page.keyboard.press("Enter");
      await passo('[data-testid="auto-continua"]', "Continua (auto)");
      await page.keyboard.press("Enter");
      await page.waitForURL(/\/prenota\/protezione/, { timeout: 20_000 });
      await page.waitForSelector(".prot");
      await passo(".azioni-passo .btn", "Continua (protezione)");
      await page.keyboard.press("Enter");
      await page.waitForURL(/\/prenota\/extra/, { timeout: 20_000 });
      await page.waitForSelector(".extra-riga");
      await passo(".azioni-passo .btn", "Continua (extra)");
      await page.keyboard.press("Enter");
      await page.waitForURL(/\/prenota\/dati/, { timeout: 20_000 });
      await page.waitForSelector("form .blocco");
      for (const [auto, v] of [["given-name", "Ada"], ["family-name", "Prova"], ["email", "ada.prova@example.test"], ["tel", "+39 000 000 0000"]]) {
        await passo(`input[autocomplete=${auto}]`, auto, 40);
        await page.keyboard.type(v);
      }
      await passo("input[autocomplete=bday]", "nascita", 10);
      await page.keyboard.type("05051990");
      await passo(".consenso input", "prima casella", 20);
      await page.keyboard.press("Space");
      await page.keyboard.press("Tab");
      for (let i = 0; i < 5 && !(await page.evaluate(() => document.activeElement?.matches(".consenso input"))); i++) await page.keyboard.press("Tab");
      await page.keyboard.press("Space");
      await passo("form button[type=submit]", "Prenota e paga", 30);
      await page.keyboard.press("Enter");
      await page.waitForURL(/stripe-finto/, { timeout: 30_000 });
      atteso(true, `tastiera ${w}: dalla ricerca al pagamento con la sola tastiera`);
    } catch (e) {
      problemi.push(`tastiera ${w}: ${e.message.split("\n")[0]} (in ${page.url().replace(SITE, "")})`);
      await page.screenshot({ path: path.join(out, `tastiera-interrotta-${w}.png`), fullPage: true }).catch(() => {});
    }
    atteso(segni.length === 0, `tastiera ${w}: fuoco sempre visibile${segni.length ? ` (senza: ${[...new Set(segni)].slice(0, 8).join("; ")})` : ""}`);
    await ctx.close();
  }
}

/* ------------------------------------------------------------------ 6. axe-core */
if (SEZIONI.includes("axe")) {
  if (!existsSync(AXE)) note.push("axe-core non trovato: controllo saltato");
  else {
    await azzera();
    const PAGINE_AXE = ["/", `/prenota/auto?${ricerca}`, `/prenota/protezione?${ricerca}&cat=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, `/prenota/dati?${ricerca}&cat=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, "/furgoni", "/contatti", "/aiuto", "/accedi", "/gestisci", "/pagina-che-non-esiste-prova"];
    for (const w of [1440, 390]) {
      const ctx = await contesto(w, false);
      for (const p of PAGINE_AXE) {
        const page = await ctx.newPage();
        await page.goto(SITE + p, { waitUntil: "networkidle" });
        await page.addScriptTag({ path: AXE });
        const v = await page.evaluate(async () => {
          // eslint-disable-next-line no-undef
          const r = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
          return r.violations.map((x) => ({ id: x.id, impact: x.impact, n: x.nodes.length, dove: x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(", ") }));
        });
        const gravi = v.filter((x) => ["serious", "critical"].includes(x.impact));
        atteso(gravi.length === 0, `axe ${w} ${p.split("?")[0]}: ${gravi.length ? gravi.map((x) => `${x.id} (${x.impact}, ${x.n}: ${x.dove})`).join("; ") : "nessuna violazione grave"}`);
        for (const x of v.filter((y) => !gravi.includes(y))) note.push(`axe ${w} ${p.split("?")[0]}: ${x.id} (${x.impact}, ${x.n}: ${x.dove})`);
        await page.close();
      }
      await ctx.close();
    }
  }
}

await browser.close();
if (note.length) console.log(`\nDA GUARDARE (${note.length}):\n- ${note.join("\n- ")}`);
console.log(problemi.length ? `\nPROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : `\nNessun problema (${esiti.length} controlli)`);
process.exit(problemi.length ? 1 : 0);
