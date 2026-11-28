// Prova LOCALE della prenotazione nativa, nel browser, contro il gestionale finto (scripts/gestionale-finto.mjs).
// Nessun dato vero, nessun pagamento vero, niente viene pubblicato.
//
//   1) node scripts/gestionale-finto.mjs
//   2) WERENT_API_URL=http://localhost:8099 WERENT_API_KEY=wr_prova_chiave-finta VITE_BOOKING_ENGINE=werent npx vite dev
//   3) PLAYWRIGHT=<cartella di playwright> node scripts/prova-prenotazione-locale.mjs
//
// Playwright non è tra le dipendenze del sito: si indica dove trovarlo (es. quello del gestionale).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const FINTO = process.env.FINTO_URL ?? "http://localhost:8099";
const SHOTS = path.resolve(process.env.SCHERMATE ?? "prove-locali/schermate");
mkdirSync(SHOTS, { recursive: true });
const pw = process.env.PLAYWRIGHT ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href) : await import("playwright");
const { chromium } = pw;

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const START = `${SITE}/prenota?from=CAG&date_from=${day(20)}&time_from=10:00&date_to=${day(23)}&time_to=10:00`;
const stato = async () => (await fetch(`${FINTO}/__prova/stato`)).json();
const imposta = (body) => fetch(`${FINTO}/__prova/config`, { method: "POST", body: JSON.stringify(body) });
const fatti = [];
const ok = (text) => { fatti.push(text); console.log(`• ${text}`); };
function must(cond, text) { if (!cond) throw new Error(text); }

async function compila(page, { marketing = false } = {}) {
  await page.goto(START);
  await page.getByTestId("cat-ECONOMY").waitFor({ timeout: 60_000 });
  await page.getByTestId("cat-ECONOMY").getByRole("button").first().click();
  await page.locator("#fn").fill("Giulia");
  await page.locator("#ln").fill("Prova");
  await page.locator("#em").fill("giulia.prova@example.test");
  await page.locator("#ph").fill("+39 000 0000000");
  await page.locator("#bd").fill("1990-05-10");
  // Il consenso marketing parte spento.
  must((await page.locator("#mkt").getAttribute("aria-checked")) === "false", "il consenso marketing è preselezionato");
  await page.locator("#terms").click();
  await page.locator("#privacy").click();
  if (marketing) await page.locator("#mkt").click();
}
const paga = (page) => page.getByRole("button", { name: /^(Paga|Pay)/ });

const browser = await chromium.launch();
const errors = [];
try {
  // Ogni prova parte da zero (il gestionale finto tiene in memoria quello che riceve).
  await fetch(FINTO + "/__prova/azzera", { method: "POST" });
  await imposta({ online: true, esito: "confermata" });
  const ctx = await browser.newContext({ locale: "it-IT", timezoneId: "Europe/Rome", viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));

  // 1. Prenotazione completa: pagamento finto riuscito, pagina di esito con il numero.
  await compila(page);
  must(!(await paga(page).isDisabled()), "il bottone Paga è spento con il modulo completo");
  // Senza le accettazioni obbligatorie non si paga.
  await page.locator("#terms").click();
  must(await paga(page).isDisabled(), "si può pagare senza accettare le condizioni");
  await page.locator("#terms").click();
  await page.screenshot({ path: `${SHOTS}/01-modulo.png`, fullPage: true });
  await paga(page).click();
  await page.waitForURL(/stripe-finto/, { timeout: 30_000 });
  await page.locator("#paga").click();
  await page.waitForURL(/\/prenotazione\/esito/, { timeout: 30_000 });
  await page.getByRole("heading", { name: "Prenotazione confermata" }).waitFor({ timeout: 30_000 });
  const code = await page.getByTestId("booking-code").textContent();
  must(/^WR-PROVA-\d{6}$/.test(code ?? ""), `numero di prenotazione inatteso: ${code}`);
  await page.screenshot({ path: `${SHOTS}/02-esito-confermata.png`, fullPage: true });
  // «Vedi la prenotazione» apre la pagina di gestione con il codice del link.
  await page.getByRole("link", { name: "Vedi la prenotazione" }).click();
  await page.waitForURL(/\/prenotazione\/WR-PROVA-\d{6}\?t=/, { timeout: 30_000 });
  await page.getByText(code).first().waitFor({ timeout: 30_000 });
  await page.screenshot({ path: `${SHOTS}/02b-la-mia-prenotazione.png`, fullPage: true });
  let s = await stato();
  must(s.bookings.length === 1, `prenotazioni ricevute dal gestionale: ${s.bookings.length}`);
  const b1 = s.bookings[0];
  must(b1.body.marketingConsent === false, "consenso marketing inviato come «sì» senza la spunta");
  must(b1.body.acceptTerms === true && b1.body.acceptPrivacy === true, "accettazioni obbligatorie non inviate");
  must(/^web-[0-9a-f-]{36}$/.test(b1.idempotencyKey), "Idempotency-Key mancante");
  must(!("turnstileToken" in b1.body) && !("website" in b1.body) && !("idempotencyKey" in b1.body), "campi dell'antispam inoltrati al gestionale");
  must(s.calls.every((c) => c.auth), "una chiamata è partita senza la chiave");
  must(!requests.some((u) => u.includes("8099/api/")), "il browser ha chiamato direttamente il gestionale");
  must(!requests.some((u) => u.includes("challenges.cloudflare.com")), "Turnstile caricato senza chiavi (deve restare spento)");
  ok(`prenotazione completa: pagamento finto riuscito, esito «confermata» con il numero ${code}; consenso marketing «no», chiave solo lato server, Turnstile spento`);

  // 2. Consenso marketing spuntato; codice promo sbagliato e poi giusto; ritorno da Stripe senza pagare; rinuncia.
  await compila(page, { marketing: true });
  await page.locator("#promo").fill("NONESISTE");
  await page.getByRole("button", { name: "Applica" }).click();
  await page.getByTestId("promo-error").waitFor({ timeout: 30_000 });
  must((await page.getByTestId("promo-error").textContent()).includes("non valido"), "codice promo sbagliato senza spiegazione");
  // (seconda revisione, 28/11) Il codice rifiutato sparisce dal campo: se restava, «Paga» lo riapplicava senza fine.
  must((await page.locator("#promo").inputValue()) === "", "codice promo rifiutato rimasto nel campo");
  await page.getByText("120,00 €").first().waitFor();
  // Codice scritto ma NON applicato: «Paga» lo applica e chiede di ricontrollare il totale, senza far pagare il prezzo pieno.
  await page.locator("#promo").fill("prova10");
  const sent = (await stato()).bookings.length;
  await paga(page).click();
  await page.getByText("Abbiamo applicato il codice promo che hai scritto").waitFor({ timeout: 30_000 });
  must((await stato()).bookings.length === sent, "prenotazione partita a prezzo pieno con un codice promo scritto e non applicato");
  await page.getByTestId("promo-ok").waitFor({ timeout: 30_000 });
  await page.getByText("Coupon PROVA10 (10 %)").waitFor();
  await page.getByText("108,00 €").first().waitFor();
  await paga(page).click();
  await page.waitForURL(/stripe-finto/, { timeout: 30_000 });
  await page.locator("#indietro").click();
  await page.getByRole("heading", { name: "Pagamento non completato" }).waitFor({ timeout: 30_000 });
  await page.screenshot({ path: `${SHOTS}/03-esito-non-completato.png`, fullPage: true });
  await page.getByRole("button", { name: "Rinuncio" }).click();
  await page.getByRole("heading", { name: "Prenotazione non completata" }).waitFor({ timeout: 30_000 });
  s = await stato();
  must(s.bookings.length === 2 && s.bookings[1].body.marketingConsent === true, "consenso marketing spuntato non arrivato al gestionale");
  must(s.bookings[1].body.couponCode === "prova10", "codice promo non arrivato al gestionale con la prenotazione");
  must(!("couponCode" in b1.body) || b1.body.couponCode == null, "codice promo inviato senza che il cliente lo abbia scritto");
  must(s.bookings[1].idempotencyKey !== b1.idempotencyKey, "stessa Idempotency-Key per due tentativi diversi");
  ok("consenso marketing e codice promo arrivati al gestionale (codice sbagliato spiegato, prezzo senza sconto); ritorno senza pagare: «riprendi o rinuncia», la rinuncia libera il blocco");

  // 3. Pagamento arrivato tardi: rimborsata. Link di esito non valido.
  await imposta({ esito: "rimborsata" });
  await compila(page);
  await paga(page).click();
  await page.waitForURL(/stripe-finto/, { timeout: 30_000 });
  await page.locator("#paga").click();
  await page.getByRole("heading", { name: /pagamento in rimborso/ }).waitFor({ timeout: 30_000 });
  await imposta({ esito: "confermata" });
  await page.goto(`${SITE}/prenotazione/esito?h=non-valido&t=x`);
  await page.getByText("Link non valido.").waitFor();
  await page.goto(`${SITE}/prenotazione/esito?h=00000000-0000-4000-8000-000000000000&t=un-gettone-che-non-esiste`);
  await page.getByText("Non riusciamo a leggere l'esito in questo momento").waitFor({ timeout: 30_000 });
  ok("esito «rimborsata», link non valido e blocco inesistente mostrano un messaggio chiaro");

  // 4. Antispam: campo trappola pieno → rifiutata senza chiamare il gestionale; poi troppe richieste dallo stesso indirizzo.
  await compila(page);
  const before = (await stato()).bookings.length;
  must(await page.locator('input[name="wr_campo_vuoto"]').evaluate((el) => el.getBoundingClientRect().right < 0 && el.tabIndex === -1), "il campo trappola è visibile o raggiungibile con la tastiera");
  await page.locator('input[name="wr_campo_vuoto"]').evaluate((el) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "http://spam.example");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await paga(page).click();
  await page.getByText("Non siamo riusciti a verificare la richiesta").waitFor({ timeout: 30_000 });
  must((await stato()).bookings.length === before, "il gestionale è stato chiamato con il campo trappola pieno");
  let limited = false;
  for (let i = 0; i < 8 && !limited; i++) {
    await paga(page).click();
    limited = await page.getByText("Troppi tentativi in poco tempo").waitFor({ timeout: 5000 }).then(() => true, () => false);
  }
  must(limited, "nessun limite dopo molti tentativi dallo stesso indirizzo");
  must((await stato()).bookings.length === before, "prenotazioni create durante la prova dell'antispam");
  await page.screenshot({ path: `${SHOTS}/04-antispam.png`, fullPage: true });
  ok("antispam: campo trappola rifiutato senza toccare il gestionale; limite per indirizzo dopo troppi tentativi");

  // 5. Prenotazioni online spente nel gestionale: prezzi sì, pagamento no.
  await imposta({ online: false });
  const off = await ctx.newPage();
  await off.goto(START);
  await off.getByTestId("cat-ECONOMY").getByRole("button").first().click();
  await off.getByTestId("online-off").waitFor({ timeout: 30_000 });
  must(await paga(off).isDisabled(), "si può pagare con le prenotazioni online spente");
  await off.screenshot({ path: `${SHOTS}/05-online-spento.png`, fullPage: true });
  await off.close();
  await imposta({ online: true });
  ok("prenotazioni online spente: ricerca e prezzi visibili, al posto del pagamento «chiamaci o scrivici»");

  // 6. Telefono: modulo ed esito senza scorrimento orizzontale.
  const phone = await browser.newContext({ locale: "it-IT", timezoneId: "Europe/Rome", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pp = await phone.newPage();
  pp.on("pageerror", (e) => errors.push(`telefono: ${e.message}`));
  await pp.goto(START);
  await pp.getByTestId("cat-ECONOMY").waitFor({ timeout: 60_000 });
  await pp.getByTestId("cat-ECONOMY").getByRole("button").first().click();
  await pp.locator("#fn").waitFor();
  must(await pp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "telefono: il modulo scorre in orizzontale");
  await pp.screenshot({ path: `${SHOTS}/06-telefono-modulo.png`, fullPage: true });
  await pp.goto(`${SITE}/prenotazione/esito?h=non-valido&t=x`);
  await pp.getByText("Link non valido.").waitFor();
  must(await pp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "telefono: l'esito scorre in orizzontale");
  ok("telefono (390 px): modulo ed esito senza scorrimento orizzontale");

  must(errors.length === 0, `errori JavaScript nelle pagine: ${errors.join(" | ")}`);
  console.log(`\nProva superata (${fatti.length} punti). Schermate in ${SHOTS}`);
} catch (e) {
  console.error(`\nPROVA FALLITA: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
