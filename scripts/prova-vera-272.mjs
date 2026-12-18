// Prova del sito contro il gestionale VERO in locale dalla 1.0.272 (16/12/2026): casi che scripts/prova-gestionale-vero.mjs non
// copre. Protezioni da compilare, lingua della pagina di Stripe, ritorno da Stripe, blocco scaduto o annullato, annullo dal
// link con rimborso in attesa, provenienza con e senza consenso, testi legali, riconsegna non consentita.
// Dati inventati, database creato e buttato, niente esce dal PC.
//   GESTIONALE=<copia del gestionale> node scripts/prova-vera-272.mjs [lingua:larghezza,…] [cartella delle schermate]
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const GEST = path.resolve(process.env.GESTIONALE ?? "../werent-management-system");
const GIRI = (process.argv[2] ?? "it:1440,de:390,ar:1440").split(",").map((x) => [x.split(":")[0], Number(x.split(":")[1])]);
const FOTO = path.resolve(process.argv[3] ?? "prove-locali/vera-272");
const STATO = path.resolve("prove-locali/vera-272.json");
const SITO = "http://localhost:3097";
mkdirSync(FOTO, { recursive: true });
rmSync(STATO, { force: true });
const problemi = [];
const atteso = (c, t) => {
  console.log(`${c ? "ok   " : "NO   "}${t}`);
  if (!c) problemi.push(t);
};
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function aspetta(cosa, fn, ms = 180_000) {
  for (const fine = Date.now() + ms; Date.now() < fine; await pausa(500)) {
    const r = await Promise.resolve().then(fn).catch(() => null);
    if (r) return r;
  }
  throw new Error(`${cosa}: non risponde`);
}
const figli = [];
const avvia = (argomenti, env) => figli.push(spawn(process.execPath, argomenti, { env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "inherit"] }));
let st = null;
let browser = null;
const pannello = async (p, corpo) => {
  const r = await fetch(st.pannello + p, corpo ? { method: "POST", body: JSON.stringify(corpo) } : undefined).then((x) => x.json());
  if (r?.error) throw new Error(`${p} ${JSON.stringify(corpo ?? "").slice(0, 120)}: ${r.error}`);
  return r;
};
const sql = (q) => pannello("/sql", { q });
const api = async (metodo, p, corpo, testate = {}) => {
  const r = await fetch(`${st.api}/api/public/v1${p}`, { method: metodo, headers: { authorization: `Bearer ${st.chiaveVera}`, ...(corpo ? { "content-type": "application/json" } : {}), ...testate }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  return { stato: r.status, ...(await r.json()) };
};
const riga = (t) => t.replace(/\s+/g, " ").trim();
const cent = (t) => Number(t.replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[^\d]/g, ""));
const pref = (l) => (l === "it" ? "" : `/${l}`);
const giorno = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let ip = Math.floor(Math.random() * 200);
let persona = 0;

async function pagina(l, w, consenso) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, locale: l, timezoneId: "Europe/Rome", extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${(ip++ % 250) + 1}` } });
  await ctx.addInitScript((c) => localStorage.setItem("werent.consent", JSON.stringify({ necessary: true, analytics: c, marketing: c })), consenso);
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.route("https://checkout.stripe.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>Stripe finto</h1>" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problemi.push(`errore js in ${page.url().split("?")[0]}: ${e.message.slice(0, 200)}`));
  return page;
}
const passo = (l, p, dal, al, altro = "") => `${SITO}${pref(l)}/prenota/${p}?da=CAG&dal=${dal}&oraDal=10:00&al=${al}&oraAl=10:00${altro}`;
const vai = (page, u) => page.goto(u, { waitUntil: "networkidle", timeout: 120_000 });

async function compila(page, email) {
  await page.locator("#riepilogo .totale strong").first().waitFor({ state: "attached", timeout: 30_000 });
  for (const [k, v] of Object.entries({ firstName: "Persona", lastName: `Inventata${++persona}`, email, phone: "+39 000 0001234", nascita: "1990-05-10" })) await page.locator(`[id$="-${k}"]`).fill(v);
  await page.locator(".consenso input").nth(0).check();
  await page.locator(".consenso input").nth(1).check();
}
/** Prenota e si ferma sulla pagina finta di Stripe; torna il numero della sessione. */
async function finoAStripe(page) {
  await page.locator("form button[type=submit]").click();
  await page.waitForURL("https://checkout.stripe.com/**", { timeout: 30_000 });
  return page.url().split("/").pop();
}
const prenotazioneDi = async (email) => (await sql(`select r.* from reservations r join customers c on c.id = r.customer_id where c.email = '${email}'`))[0];

async function prova() {
  const { chromium } = await import(pathToFileURL(path.join(GEST, "node_modules/playwright/index.mjs")).href);
  browser = await chromium.launch();
  const salute = await fetch(`${st.api}/api/health`).then((r) => r.json());
  console.log(`gestionale ${salute.version}`);

  /* ---------------- 1. protezioni da compilare */
  await sql("update insurance_packages set damage_deductible_tier1_cents = null, damage_deductible_tier2_cents = null, theft_deductible_tier1_cents = null, theft_deductible_tier2_cents = null");
  let cfg = await api("GET", "/config?lang=it");
  atteso(cfg.protections.length === 0 && cfg.rules.protectionRequired === true, `vuote: /config ${cfg.protections.length} protezioni, protezione obbligatoria ${cfg.rules.protectionRequired}`);
  const economy = cfg.categories.find((c) => c.code === "ECONOMY");
  const sede = Object.fromEntries(cfg.branches.map((b) => [b.code, b.id]));
  await pausa(1500);
  for (const [l, w] of GIRI) {
    const page = await pagina(l, w, false);
    for (const p of ["auto", "protezione", "dati"]) {
      await vai(page, passo(l, p, giorno(20), giorno(23), p === "auto" ? "" : `&cat=${economy.id}`));
      const testo = riga(await page.locator("main").innerText());
      atteso((await page.locator(".solo-sede a[href^='tel:'], .solo-sede a[href^='mailto:']").count()) > 0 && !/€/.test(testo), `${l} ${w} vuote, passo ${p}: «${testo.slice(0, 90)}», nessun prezzo`);
    }
    await page.screenshot({ path: path.join(FOTO, `vuote-${l}-${w}.png`), fullPage: true });
    await page.context().close();
  }
  const viaggio = { pickupBranchId: sede.CAG, returnBranchId: sede.CAG, pickupAt: `${giorno(20)}T10:00:00Z`, returnAt: `${giorno(23)}T10:00:00Z`, lang: "it" };
  const cliente = (n) => ({ firstName: "Persona", lastName: `Api${n}`, email: `api${n}@example.com`, phone: "+39 000 0001234" });
  const corpo = (n, altro = {}) => ({ ...viaggio, categoryId: economy.id, insurancePackageId: null, extras: [], driverBirthDate: "1990-05-10", customer: cliente(n), acceptTerms: true, acceptPrivacy: true, marketingConsent: false, ...altro });
  const senza = await api("POST", "/bookings", corpo(1), { "idempotency-key": "prova-vuote-1" });
  atteso(senza.stato === 422, `vuote: il gestionale rifiuta la prenotazione (${senza.stato} ${senza.error?.code ?? senza.code ?? ""})`);

  const compilaProt = (codice, danni, furto) => sql(`update insurance_packages set to_verify = false, damage_deductible_tier1_cents = ${danni}, damage_deductible_tier2_cents = ${danni + 50000}, theft_deductible_tier1_cents = ${furto}, theft_deductible_tier2_cents = ${furto + 50000} where code ${codice} returning code`);
  const c1 = await compilaProt("like 'NESSUNA%'", 250000, 300000);
  const c2 = await compilaProt("like 'BASIC%'", 150000, 200000);
  atteso(c1.length === 1 && c2.length === 1, `compilate ${c1.map((x) => x.code)} e ${c2.map((x) => x.code)}`);
  cfg = await api("GET", "/config?lang=it");
  const nomi = cfg.protections.map((p) => p.name);
  atteso(cfg.protections.length === 2 && cfg.rules.protectionRequired === false, `due compilate: ${nomi.join(", ")}, obbligatoria ${cfg.rules.protectionRequired}`);
  const basic = cfg.protections.find((p) => /basic/i.test(p.name));
  const cella = basic?.byCategory.find((c) => c.categoryId === economy.id);
  atteso(cella?.damageDeductibleCents === (economy.protectionTier === 2 ? 200000 : 150000) && cella?.theftDeductibleCents === (economy.protectionTier === 2 ? 250000 : 200000), `Basic in /config: danni ${cella?.damageDeductibleCents}, furto ${cella?.theftDeductibleCents}`);
  await pausa(1500);

  /* ---------------- 2. testi legali, riconsegna a Linate */
  for (const [tipo, via] of [["condizioni", "condizioni-generali"], ["privacy", "privacy-policy"], ["cookie", "cookie-policy"]]) {
    const t = await api("GET", `/testi-legali/${tipo}?lang=it`);
    const page = await pagina("it", 1440, false);
    await vai(page, `${SITO}/${via}`);
    const testo = riga(await page.locator("main").innerText());
    const frasi = (t.body ?? "").split("\n").map((x) => riga(x.replace(/^[#\-\d.\s]+/, "").replace(/\*\*|\[([^\]]*)\]\([^)]*\)/g, "$1"))).filter((x) => x.length > 60);
    const mancanti = frasi.filter((x) => !testo.includes(x.slice(0, 60)));
    atteso(t.stato === 200 && t.version === "2026-12-16" && frasi.length > 3 && mancanti.length === 0, `testo ${tipo}: versione ${t.version}, ${t.status}, ${frasi.length} paragrafi, mancanti ${mancanti.length}${mancanti[0] ? ` («${mancanti[0].slice(0, 80)}»)` : ""}`);
    await page.screenshot({ path: path.join(FOTO, `legale-${tipo}.png`), fullPage: true });
    await page.context().close();
  }
  const verso = (da, a) => api("POST", "/search", { ...viaggio, pickupBranchId: sede[da], returnBranchId: sede[a] });
  console.log(`info  one-way in /config: ${JSON.stringify(cfg.oneWay.map((o) => [cfg.branches.find((b) => b.id === o.fromBranchId)?.code, cfg.branches.find((b) => b.id === o.toBranchId)?.code, o.feeCents, o.allowed]))}`);
  const libera = await verso("CAG", "LIN");
  console.log(`info  CAG → LIN senza riga one-way: ${libera.stato}, disponibili ${libera.results?.filter((x) => x.available).length}`);
  for (const da of ["CAG", "OLB"]) await sql(`insert into one_way_fees (from_branch_id, to_branch_id, fee_cents, allowed) values ('${sede[da]}', '${sede.LIN}', 0, false) on conflict (from_branch_id, to_branch_id) do update set allowed = false`);
  const vietata = await verso("CAG", "LIN");
  atteso(!vietata.results?.some((x) => x.available), `CAG → LIN non consentita: ${vietata.stato}, ${vietata.results?.[0]?.reasonCode ?? vietata.error?.code ?? vietata.code}`);
  await pausa(1500);
  for (const [l, w] of GIRI) {
    const page = await pagina(l, w, false);
    await vai(page, `${passo(l, "auto", giorno(20), giorno(23))}&a=LIN`);
    const testo = riga(await page.locator("main").innerText());
    atteso((await page.locator(".auto__prezzo button:not([disabled])").count()) === 0, `${l} ${w} riconsegna a Linate: nessuna auto prenotabile`);
    console.log(`info  ${l}: ${testo.slice(0, 260)}`);
    await page.screenshot({ path: path.join(FOTO, `linate-${l}-${w}.png`), fullPage: true });
    await page.context().close();
  }

  /* ---------------- 3. stessa chiave, gettone antispam nuovo */
  const chiave = { "idempotency-key": "prova-gettone-1" };
  const a1 = await api("POST", "/bookings", corpo(2, { turnstileToken: "gettone-uno" }), chiave);
  const a2 = await api("POST", "/bookings", corpo(2, { turnstileToken: "gettone-due" }), chiave);
  atteso(a1.stato === 201 && a2.stato === 201 && a1.holdId === a2.holdId, `ripresa con gettone nuovo: ${a1.stato} e ${a2.stato}, stesso blocco ${a1.holdId === a2.holdId}`);
  const a3 = await api("POST", "/bookings", corpo(2, { notes: "cambiata" }), chiave);
  atteso(a3.stato === 422, `stessa chiave con dati diversi: ${a3.stato}`);
  await api("POST", `/holds/${a1.holdId}/cancel`, { t: a1.holdToken });

  /* ---------------- 4. per lingua: pagamento, ritorno, scadenza, annulli, provenienza */
  let g = 45; // oltre il giorno di chiusura di prova (40)
  for (const [l, w] of GIRI) {
    const n = (x) => `${l} ${w}: ${x}`;
    const dati = (d, altro = "", giorni = 3) => passo(l, "dati", giorno(d), giorno(d + giorni), `&cat=${economy.id}&prot=${basic.id}${altro}`);
    const bloccati = async (email) => sql(`select h.id, h.status from web_holds h join customers c on c.id = h.customer_id where c.email = '${email}' order by h.created_at`);

    /* protezioni a video */
    let page = await pagina(l, w, false);
    await vai(page, passo(l, "protezione", giorno(20), giorno(23), `&cat=${economy.id}`));
    const schede = (await page.locator(".prot").allInnerTexts()).map(riga);
    atteso(schede.length === 2, n(`protezioni a video: ${schede.map((x) => x.slice(0, 160)).join(" || ")}`));
    await page.screenshot({ path: path.join(FOTO, `protezioni-${l}-${w}.png`), fullPage: true });
    await page.context().close();

    for (const consenso of [true, false]) {
      /* arrivo da un annuncio, prenotazione, ritorno con Indietro, pagamento */
      const email = `cliente.${l}.${consenso ? "si" : "no"}@example.com`;
      g += 5;
      // Sotto le 48 ore un noleggio lungo: versato più della penale minima (80 €), così c'è anche un rimborso parziale.
      const giorni = consenso ? 3 : 24;
      page = await pagina(l, w, consenso);
      await vai(page, dati(g, "&gclid=G1prova&gbraid=B1prova&wbraid=W1prova&utm_source=prova&utm_medium=cpc&utm_campaign=inventata", giorni));
      await compila(page, email);
      let sessione = await finoAStripe(page);
      const aperta = await pannello(`/sessione?id=${sessione}`);
      atteso(aperta.lang === l, n(`lingua mandata a Stripe «${aperta.lang}»`));
      await page.goBack({ waitUntil: "networkidle" });
      const ripresa = (await page.locator('[id$="-email"]').inputValue()) === email;
      if (!ripresa) await compila(page, email);
      const seconda = await finoAStripe(page);
      console.log(`info  ${n(`dopo Indietro: pagina ${ripresa ? "ripresa com'era" : "ricaricata"}, ${seconda === sessione ? "stessa" : "nuova"} pagina di pagamento, blocchi ${(await bloccati(email)).map((x) => x.status)}`)}`);
      atteso(!ripresa || seconda === sessione, n("ripresa com'era: stessa pagina di pagamento"));
      sessione = seconda;
      const pagato = await pannello("/paga", { sessione });
      await vai(page, pagato.successUrl);
      await page.locator("[data-testid=booking-code]").waitFor({ timeout: 30_000 });
      if (!consenso) g += 22;
      const codice = riga(await page.locator("[data-testid=booking-code]").innerText());
      atteso((await page.evaluate(() => document.documentElement.lang)).startsWith(l), n("pagina dell'esito nella sua lingua"));
      const r = await prenotazioneDi(email);
      const attesa = consenso ? ["G1prova", "B1prova", "W1prova", "prova", "cpc", "inventata"] : [null, null, null, null, null, null];
      const salvata = [r.gclid, r.gbraid, r.wbraid, r.utm_source, r.utm_medium, r.utm_campaign];
      atteso(JSON.stringify(salvata) === JSON.stringify(attesa), n(`provenienza ${consenso ? "con" : "senza"} consenso: ${JSON.stringify(salvata)}`));
      atteso(r.code === codice && r.web_terms_accepted_at && r.web_terms_version, n(`prenotazione ${codice}, condizioni accettate versione ${r.web_terms_version}`));
      if (!ripresa && seconda) await pannello("/scaduti", {});

      /* annullo dal link dell'email: oltre 48 ore (consenso) o sotto (senza) */
      const posta = await pannello(`/posta?a=${email}`);
      const link = posta.map((m) => /https?:\/\/[^\s"<>]+\/prenotazione\/WR-[^\s"<>]+/.exec(m.testo)?.[0]).find(Boolean);
      atteso(link, n(`link nell'email di conferma (${posta.length} email)`));
      const presto = !consenso;
      if (presto) await sql(`update reservations set pickup_at = now() + interval '24 hours', return_at = now() + interval '96 hours' where id = '${r.id}'`);
      const pagati = (await sql(`select coalesce(sum(amount_cents), 0)::int as c from payments where reservation_id = '${r.id}' and kind = 'incasso' and status = 'riuscito'`))[0].c;
      await pannello("/stripe", { refundState: "pending" });
      const u = new URL(link);
      await vai(page, `${SITO}${pref(l)}${u.pathname.replace(/^\/(de|ar|en|es|fr|pt|ru|zh)\//, "/")}${u.search}`);
      const gestisci = page.locator('section[aria-labelledby="t-ritiro"]');
      await gestisci.locator("button.btn--contorno").last().click();
      const avviso = riga(await gestisci.locator(".avviso-riga p").first().innerText());
      const giornaliera = r.price_breakdown.dailyRateCents ?? 0;
      const penale = presto ? Math.min(pagati, Math.max(8000, giornaliera)) : 0;
      await page.screenshot({ path: path.join(FOTO, `annullo-${presto ? "sotto" : "oltre"}-${l}-${w}.png`), fullPage: true });
      await gestisci.locator(".btn--scuro").click();
      await gestisci.locator(".btn--scuro").waitFor({ state: "detached", timeout: 30_000 });
      await page.waitForLoadState("networkidle");
      const dopo = riga(await page.locator(".avviso-riga").first().innerText());
      const rimborso = (await sql(`select status::text, amount_cents, provider_ref, refund_of_id from payments where reservation_id = '${r.id}' and kind = 'rimborso'`))[0];
      const stato = (await sql(`select status::text from reservations where id = '${r.id}'`))[0].status;
      atteso(stato === "annullata" && (pagati === penale ? !rimborso : rimborso?.status === "in_attesa" && rimborso.amount_cents === pagati - penale), n(`annullo ${presto ? "sotto" : "oltre"} le 48 ore: versato ${pagati}, penale attesa ${penale}, rimborso ${rimborso?.amount_cents} ${rimborso?.status}; avviso «${avviso}»; dopo «${dopo}»`));
      atteso(!presto || cent(avviso).toString().includes(String(penale)) , n(`penale scritta nell'avviso (${penale})`));
      atteso(!presto || (penale > 0 && rimborso), n("sotto le 48 ore c'è anche un rimborso parziale"));
      const ancora = await api("POST", `/bookings/${codice}/cancel`, { t: u.searchParams.get("t"), lang: l });
      atteso(ancora.stato === 409, n(`secondo annullo rifiutato: ${ancora.stato}`));
      if (rimborso) {
        const [orig] = await sql(`select provider_ref from payments where id = '${rimborso.refund_of_id}'`);
        await pannello("/evento", { type: "refund.updated", object: { id: rimborso.provider_ref, payment_intent: orig.provider_ref, status: "succeeded", amount: rimborso.amount_cents } });
        const righe = await sql(`select status::text, paid_at from payments where reservation_id = '${r.id}' and kind = 'rimborso'`);
        atteso(righe.length === 1 && righe[0].status === "riuscito" && righe[0].paid_at, n(`rimborso confermato da Stripe: ${righe.map((x) => x.status)}`));
        await vai(page, page.url());
        await page.screenshot({ path: path.join(FOTO, `annullata-${presto ? "sotto" : "oltre"}-${l}-${w}.png`), fullPage: true });
      }
      await pannello("/stripe", { refundState: "succeeded" });
      await page.context().close();
    }

    /* blocco scaduto, poi annullato: chiave nuova. La pagina resta aperta (come quando il browser la riprende): qui Stripe non si
       apre, così lo stato non si perde. */
    g += 5;
    const email = `blocco.${l}@example.com`;
    page = await pagina(l, w, false);
    await page.context().unroute("https://checkout.stripe.com/**");
    const chieste = [];
    await page.context().route("https://checkout.stripe.com/**", (r) => (chieste.push(r.request().url().split("/").pop()), r.abort("aborted")));
    await vai(page, dati(g));
    await compila(page, email);
    const premi = async (quante) => {
      await page.locator("form button[type=submit]").click();
      await aspetta("pagina di pagamento", () => chieste.length >= quante, 30_000);
      await pausa(300);
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
      await pausa(300);
    };
    await premi(1);
    await premi(2);
    atteso(chieste[0] === chieste[1], n("ripreme con il blocco valido: stessa pagina di pagamento"));
    await sql(`update web_holds set expires_at = now() - interval '1 minute' where status = 'attivo' and customer_id in (select id from customers where email = '${email}')`);
    await pannello("/scaduti", {});
    await premi(3);
    let b = await bloccati(email);
    atteso(chieste[2] !== chieste[1] && b.map((x) => x.status).join() === "scaduto,attivo", n(`ripreme dopo la scadenza: pagina nuova, blocchi ${b.map((x) => x.status)}`));
    const aperta = await pannello(`/sessione?id=${chieste[2]}`);
    const altra = await page.context().newPage();
    await vai(altra, aperta.cancelUrl);
    await altra.locator(".esito__azioni button").last().click();
    await aspetta("rinuncia", async () => (await bloccati(email)).at(-1).status === "annullato", 20_000).catch(() => null);
    await altra.close();
    await premi(4);
    b = await bloccati(email);
    atteso(chieste[3] !== chieste[2] && b.map((x) => x.status).join() === "scaduto,annullato,attivo", n(`ripreme dopo la rinuncia: pagina nuova, blocchi ${b.map((x) => x.status)}`));
    await page.context().close();
  }
}

try {
  avvia(["--import", pathToFileURL(path.join(GEST, "node_modules/tsx/dist/loader.mjs")).href, "scripts/gestionale-vero.mts", STATO], { GESTIONALE: GEST, SITO_URL: SITO });
  st = await aspetta("gestionale vero", () => JSON.parse(readFileSync(STATO, "utf8")));
  const finto = "http://127.0.0.1:9";
  avvia(["node_modules/vite/bin/vite.js", "dev", "--port", "3097", "--strictPort"], { WERENT_API_URL: st.api, WERENT_API_KEY: st.chiaveVera, VITE_BOOKING_ENGINE: "werent", VITE_SUPABASE_URL: finto, VITE_SUPABASE_PUBLISHABLE_KEY: "finta", SUPABASE_URL: finto, SUPABASE_PUBLISHABLE_KEY: "finta", SUPABASE_SERVICE_ROLE_KEY: "finta", STRIPE_SECRET_KEY: "", TURNSTILE_SECRET_KEY: "" });
  await aspetta("sito", () => fetch(SITO).then((r) => r.ok));
  await prova();
} catch (e) {
  const p = browser?.contexts().at(-1)?.pages().at(-1);
  await p?.screenshot({ path: path.join(FOTO, "interrotta.png"), fullPage: true }).catch(() => null);
  problemi.push(`interrotta${p ? ` in ${p.url().split("?")[0]}` : ""}: ${String(e?.message ?? e).slice(0, 600)}`);
} finally {
  await browser?.close();
  if (st) await pannello("/fine", {}).catch(() => null);
  for (const p of figli) p.kill();
  rmSync(STATO, { force: true });
}
console.log(problemi.length ? `PROBLEMI (${problemi.length}):\n- ${problemi.join("\n- ")}` : "Nessun problema");
process.exit(problemi.length ? 1 : 0);
