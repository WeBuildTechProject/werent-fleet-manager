// Gestionale FINTO per le prove locali del sito (nessun dato vero, nessun pagamento vero, dati inventati).
// Risponde come l'API /api/public/v1 descritta in werent-management-system/docs/werent/API-SITO.md (1.0.256: catalogo
// ricco delle sedi, protezioni per categoria, siteTest e codici PROVA-, Turnstile verificato qui, accesso all'anteprima
// §3ter; 1.0.257 §3quater: testi legali, richieste, recensioni, WhatsApp/punto d'incontro/navetta delle sedi,
// maxQuantity degli extra, ricerca della prenotazione) più l'area riservata WeRent First (/member/*), e ha una pagina
// «Stripe finto» con due bottoni (paga / torna indietro). Tiene in memoria quello che riceve.
//
//   node scripts/gestionale-finto.mjs            (porta 8099)
//   GET  /__prova/stato                          cosa ha ricevuto
//   POST /__prova/azzera                         torna allo stato iniziale
//   POST /__prova/config  {...}                  cambia il comportamento, per esempio:
//        {"online": false}                       prenotazioni online spente
//        {"esito": "rimborsata"}                 esito del pagamento finto (confermata | rimborsata | non_riuscita)
//        {"siteTest": true}                      chiave di prova dell'anteprima: codici PROVA-…
//        {"turnstile": "1x00000000000000000000AA"}  chiave pubblica di prova di Cloudflare: il gettone finto
//                                                «XXXX.DUMMY.TOKEN.XXXX» passa, gli altri no
//        {"errori": {"/bookings": ["sandbox_live_payments", 503]}}  errore fisso su una chiamata
//        {"anteprimaAttivo": false}              /anteprima/verifica risponde {"attivo": false}
//        {"legali": false}                       /testi-legali/:tipo risponde 404 (il sito usa i testi di riserva)
//        {"recensioni": {"summaries": [...], "reviews": [...]}}  recensioni pubblicate (di partenza nessuna)
//        {"richiesteGiu": true}                  /richieste risponde 503 (il sito mostra l'errore con booking@)
//        {"linkScaduto": true}                   GET /bookings/:code risponde 410 link_expired
//   GET  /api/public/v1/testi-legali/:tipo       (P7, 1.0.257) testo legale di prova: { …, version, body, status }
//   POST /api/public/v1/prenotazioni/cerca       (P6, 1.0.257) numero + email: sempre 202 {"ok": true}
//   POST /api/public/v1/richieste                (P12, 1.0.257) 201 {"ok": true, "code": "RS-…", "siteTest"}
//   GET  /api/public/v1/recensioni               (P13, 1.0.257) quelle di {"recensioni"}; di partenza liste vuote
//   /api/public/v1/member/*                      (P8) area riservata: access, activate, me, rentals, invoices, logout
//   GET  /__prova/link-accesso?email=…           ultimo link di accesso «mandato» a quell'email (al posto dell'email)
//   GET  /anteprima-accesso?ritorno=/percorso    pagina di passaggio finta del gestionale (bottone «Entra»)
import { createServer } from "node:http";
import { generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";

const PORT = Number(process.env.PORT_FINTO ?? 8099);
const KEY = process.env.WERENT_API_KEY ?? "wr_prova_chiave-finta";
const SITE = process.env.SITO_URL ?? "http://localhost:3000";
const ORIGINE = `http://localhost:${PORT}`;
const GETTONE_PROVA_TURNSTILE = "XXXX.DUMMY.TOKEN.XXXX";

const tutti = (opensAt, closesAt) => [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAt, closesAt }));
// (1.0.257) Campi della sede: WhatsApp, punto d'incontro e navetta (null se lo staff non li ha scritti).
const extraSede = { CAG: { whatsapp: "+39 000 000 0009", meetingPoint: "Punto d'incontro di prova: banco nell'area arrivi.", shuttleInfo: null }, OLB: { whatsapp: null, meetingPoint: null, shuttleInfo: null }, LIN: { whatsapp: null, meetingPoint: null, shuttleInfo: "Navetta di prova dal terminal: ogni 20 minuti." } };
const branchesBase = [
  { id: "11111111-1111-4111-8111-111111111111", code: "CAG", name: "Cagliari Elmas Aeroporto (prova)", city: "Elmas", address: "Via di prova 1", postalCode: "09030", province: "CA", phone: "+39 000 000 0001", mobile: null, email: "sede-prova@example.test", description: "Sede di prova.", isAirport: true, afterHoursAvailable: false, afterHoursFeeCents: null, afterHoursNotes: null, shuttleAvailable: false, showFlightDetails: true, seasonStart: null, seasonEnd: null, openingHours: tutti("07:00", "23:00"), pickupHours: tutti("07:00", "23:00"), returnHours: tutti("07:00", "23:00"), closedDays: [], specialDays: [] },
  { id: "22222222-2222-4222-8222-222222222222", code: "OLB", name: "Olbia Aeroporto (prova)", city: "Olbia", address: "Via di prova 2", postalCode: "07026", province: "SS", phone: "+39 000 000 0002", mobile: null, email: null, description: null, isAirport: true, afterHoursAvailable: false, afterHoursFeeCents: null, afterHoursNotes: null, shuttleAvailable: false, showFlightDetails: true, seasonStart: "05-01", seasonEnd: "09-30", openingHours: tutti("08:00", "20:00"), pickupHours: tutti("08:00", "20:00"), returnHours: tutti("08:00", "20:00"), closedDays: [], specialDays: [] },
  { id: "33333333-3333-4333-8333-333333333333", code: "LIN", name: "Milano Linate Aeroporto (prova)", city: "Segrate", address: "Via di prova 3", postalCode: "20054", province: "MI", phone: "+39 000 000 0003", mobile: null, email: null, description: null, isAirport: true, afterHoursAvailable: false, afterHoursFeeCents: null, afterHoursNotes: null, shuttleAvailable: true, showFlightDetails: true, seasonStart: null, seasonEnd: null, openingHours: tutti("06:00", "01:00"), pickupHours: tutti("06:00", "01:00"), returnHours: tutti("06:00", "01:00"), closedDays: [], specialDays: [] },
];
const branches = branchesBase.map((b) => ({ ...b, ...extraSede[b.code] }));
const cat = (id, code, name, models, seats, transmission, isCommercial, daily, deposit) => ({ id, code, name, description: "Categoria di prova", exampleModels: models, seats, doors: isCommercial ? 3 : 5, largeBags: isCommercial ? null : 2, smallBags: isCommercial ? null : 1, transmission, fuelType: "benzina", isCommercial, minDriverAge: 21, protectionTier: 1, depositCents: deposit, _daily: daily });
const categoriesFull = [
  cat("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "ECONOMY", "Economy", "Modello piccolo di prova o simile", 4, "manuale", false, 4000, 80000),
  cat("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "COMPATTE", "Compatte", "Modello medio di prova o simile", 5, "manuale", false, 6000, 100000),
  cat("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", "FAM_AUT", "Familiare automatica", "Modello familiare di prova o simile", 5, "automatico", false, 8000, 120000),
  cat("ffffffff-ffff-4fff-8fff-ffffffffffff", "FURGONE_L2", "Furgone L2", "Furgone di prova o simile", 3, "manuale", true, 9000, 150000),
];
const categories = categoriesFull.map(({ _daily, ...c }) => c);
const NON_DISPONIBILE = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const extras = [
  { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", code: "SEGGIOLINO", name: "Seggiolino (prova)", pricing: "giorno", priceCents: 800, priceTier2Cents: null, maxPerRentalCents: 5600, maxQuantity: 3 },
  { id: "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2", code: "GUIDATORE", name: "Guidatore aggiuntivo (prova)", pricing: "noleggio", priceCents: 2500, priceTier2Cents: null, maxPerRentalCents: null, maxQuantity: 1 },
];
const perCategoria = (prezzo, danni, furto) => categoriesFull.map((c) => ({ categoryId: c.id, dailyPriceCents: prezzo, damageDeductibleCents: danni, theftDeductibleCents: furto, depositCents: c.depositCents }));
const protections = [
  { id: "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0", code: "NESSUNA", name: "Nessuna", description: "Franchigia piena (prova).", dailyPriceCents: 0, dailyPriceTier2Cents: null, deductibleNote: null, depositByCategory: {}, recommended: false, coveredDamages: [], excludedDamages: ["Pneumatici"], byCategory: perCategoria(0, 150000, 200000) },
  { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", code: "PLUS", name: "Protezione di prova", description: "Solo per le prove.", dailyPriceCents: 1500, dailyPriceTier2Cents: null, deductibleNote: null, depositByCategory: {}, recommended: true, coveredDamages: ["Carrozzeria"], excludedDamages: ["Pneumatici"], byCategory: perCategoria(1500, 30000, 50000) },
];
const rules = { driverAgeMin: 21, driverAgeMax: 80, minLeadHours: 2, holdMinutes: 15, advancePct: 20, fullPaymentWithinDays: 7, cancellationNoticeHours: 48, cancellationMinPenaltyCents: 8000 };

// Accesso all'anteprima (§3ter): chiave Ed25519 creata a ogni avvio, codici monouso di 60 secondi.
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const KID = `finto-${randomBytes(4).toString("hex")}`;
const jwkPubblica = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "EdDSA", use: "sig" };
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
function firmaGettone(utente) {
  const iat = Math.floor(Date.now() / 1000);
  const testo = `${b64({ alg: "EdDSA", typ: "JWT", kid: KID })}.${b64({ iss: ORIGINE, aud: "anteprima", sub: utente.id, name: utente.nome, iat, exp: iat + 28800, jti: randomUUID() })}`;
  return `${testo}.${sign(null, Buffer.from(testo), privateKey).toString("base64url")}`;
}
const UTENTE_PROVA = { id: "99999999-9999-4999-8999-999999999999", nome: "Persona di prova" };

const iniziale = () => ({ online: true, esito: "confermata", siteTest: false, turnstile: null, errori: {}, anteprimaAttivo: true, legali: true, recensioni: { summaries: [], reviews: [] }, richiesteGiu: false, linkScaduto: false, bookings: [], calls: [], ricerche: [], richieste: [], accessi: [], counter: 0, contaRichieste: 0 });

// (P8) Area riservata di prova: un solo cliente inventato, con due noleggi e una fattura inventati.
const CLIENTE_AREA = { email: "cliente.prova@example.test", name: "Cliente Di Prova" };
const NOLEGGI_AREA = [
  { code: "WR-PROVA-900001", status: "confermata", pickupAt: "2027-03-01T09:00:00.000Z", returnAt: "2027-03-05T09:00:00.000Z", totalCents: 24000, days: 4 },
  { code: "WR-PROVA-900000", status: "chiusa", pickupAt: "2026-08-10T08:00:00.000Z", returnAt: "2026-08-12T08:00:00.000Z", totalCents: 12000, days: 2 },
];
const FATTURE_AREA = [{ id: "f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0", number: "PROVA/2026/1", issueDate: "2026-08-12", totalCents: 12000, status: "emessa" }];

// (P7) Testi legali di PROVA (inventati, nessun valore legale), per vedere la resa del Markdown semplice.
const TESTI_LEGALI = Object.fromEntries(
  ["privacy", "cookie", "termini", "condizioni"].map((tipo) => [
    tipo,
    `# Testo di prova (${tipo})\n\nQuesto è un testo **inventato** per le prove del sito: non ha valore legale.\n\n## A. Prima sezione\n\n### A.1 Prima clausola\n\nUn paragrafo con un [collegamento](https://www.example.com) e un *corsivo*.\n\n- prima voce\n- seconda voce\n\n1. primo passo\n2. secondo passo\n\n### A.10 Clausola con l'ancora\n\nTesto della clausola. Un collegamento non ammesso resta testo: [prova](javascript:alert(1)).`,
  ]),
);
const state = { ...iniziale(), idempotency: new Map(), holds: new Map(), codiciAnteprima: new Map(), linkArea: new Map(), sessioniArea: new Set() };

const days = (b) => Math.max(1, Math.ceil((new Date(b.returnAt) - new Date(b.pickupAt)) / 86_400_000));
const giornoMese = (iso) => new Date(iso).toISOString().slice(5, 10);
function problemaViaggio(b) {
  const pick = branches.find((x) => x.id === b.pickupBranchId);
  const ret = branches.find((x) => x.id === b.returnBranchId);
  if (!pick || !ret) return [422, "invalid_branch", "Sede non valida"];
  if (new Date(b.returnAt) <= new Date(b.pickupAt)) return [422, "invalid_period", "La riconsegna deve essere dopo il ritiro"];
  if (new Date(b.pickupAt).getTime() - Date.now() < rules.minLeadHours * 3_600_000) return [422, "too_soon", `Serve un preavviso di almeno ${rules.minLeadHours} ore`];
  for (const [s, iso] of [[pick, b.pickupAt], [ret, b.returnAt]]) {
    if (s.seasonStart && s.seasonEnd) {
      const md = giornoMese(iso);
      if (md < s.seasonStart || md > s.seasonEnd) return [422, "branch_closed_season", `${s.name} è chiusa in questo periodo`];
    }
  }
  return null;
}
function quoteFor(b) {
  const d = days(b);
  const c = categoriesFull.find((x) => x.id === b.categoryId) ?? categoriesFull[0];
  const daily = c._daily;
  const lines = [{ kind: "noleggio", code: null, label: `Noleggio ${d} giorni`, quantity: d, unitCents: daily, totalCents: d * daily }];
  for (const e of b.extras ?? []) {
    const x = extras.find((y) => y.id === e.extraId);
    if (!x || !(e.quantity > 0)) continue;
    const unit = x.pricing === "giorno" ? Math.min(x.maxPerRentalCents ?? Infinity, x.priceCents * d) : x.priceCents;
    lines.push({ kind: "extra", code: x.code, label: x.name, quantity: e.quantity, unitCents: unit, totalCents: unit * e.quantity });
  }
  const p = protections.find((x) => x.id === b.insurancePackageId);
  if (p && p.dailyPriceCents > 0) lines.push({ kind: "protezione", code: p.code, label: p.name, quantity: d, unitCents: p.dailyPriceCents, totalCents: p.dailyPriceCents * d });
  // Codice promo di prova: PROVA10 toglie il 10 % dal noleggio.
  if (b.couponCode && b.couponCode.toUpperCase() === "PROVA10") lines.push({ kind: "sconto", code: "PROVA10", label: "Coupon PROVA10 (10 %)", quantity: 1, unitCents: -Math.round(d * daily * 0.1), totalCents: -Math.round(d * daily * 0.1) });
  return { days: d, dailyRateCents: daily, lines, totalCents: lines.reduce((a, l) => a + l.totalCents, 0), afterHoursPickup: false, afterHoursReturn: false };
}
const deposito = (b) => categoriesFull.find((x) => x.id === b.categoryId)?.depositCents ?? 80000;
function holdView(h) {
  const live = h.status === "attivo" && new Date(h.expiresAt) > new Date();
  return {
    holdId: h.id,
    state: h.status === "confermato" ? "confermata" : h.status === "attivo" ? (live ? "in_attesa_pagamento" : "in_verifica") : h.status === "rimborsato" ? "rimborsata" : "non_riuscita",
    expiresAt: h.expiresAt,
    totalCents: h.totalCents,
    payNowCents: h.payNowCents,
    payment: live ? { url: `${ORIGINE}/stripe-finto?h=${h.id}`, amountCents: h.payNowCents, expiresAt: h.expiresAt } : null,
    booking: h.code ? { code: h.code, manageToken: "codice-di-gestione-finto-0001", manageUrl: `${SITE}/prenotazione/${h.code}?t=codice-di-gestione-finto-0001` } : null,
    siteTest: h.siteTest,
  };
}

const send = (res, status, body, headers = {}) => {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "content-type": typeof body === "string" ? "text/html; charset=utf-8" : "application/json", ...headers });
  res.end(text);
};
const fail = (res, status, error, message) => send(res, status, { error, message });
const percorsoSicuro = (v) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !/[\s\\]/.test(v) && v.length <= 1000 ? v : "/");

createServer(async (req, res) => {
  const url = new URL(req.url, ORIGINE);
  let raw = "";
  for await (const chunk of req) raw += chunk;
  let body = null;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    return fail(res, 400, "invalid", "Corpo non valido");
  }
  const p = url.pathname;

  if (p === "/__prova/stato") return send(res, 200, { online: state.online, siteTest: state.siteTest, bookings: state.bookings, calls: state.calls, ricerche: state.ricerche, richieste: state.richieste, accessi: state.accessi, holds: [...state.holds.values()] });
  if (p === "/__prova/link-accesso") {
    const v = [...state.linkArea.entries()].reverse().find(([, e]) => e === url.searchParams.get("email"));
    return v ? send(res, 200, { url: `${SITE}/area-riservata?accesso=${encodeURIComponent(v[0])}` }) : fail(res, 404, "not_found", "Nessun link");
  }
  if (p === "/__prova/azzera" && req.method === "POST") {
    Object.assign(state, iniziale());
    state.idempotency.clear();
    state.holds.clear();
    state.codiciAnteprima.clear();
    state.linkArea.clear();
    state.sessioniArea.clear();
    return send(res, 200, { ok: true });
  }
  if (p === "/__prova/config" && req.method === "POST") {
    Object.assign(state, body);
    return send(res, 200, { ok: true });
  }
  // Pagina di passaggio finta del gestionale: nel vero c'è l'accesso con email, password e 2FA.
  if (p === "/anteprima-accesso") {
    const ritorno = percorsoSicuro(url.searchParams.get("ritorno") ?? "/");
    const codice = randomBytes(32).toString("base64url");
    state.codiciAnteprima.set(codice, { scade: Date.now() + 60_000, ritorno });
    const vai = `${SITE}/__accesso?codice=${codice}&ritorno=${encodeURIComponent(ritorno)}`;
    return send(res, 200, `<!doctype html><meta charset="utf-8"><title>Gestionale finto</title><h1>Accesso all'anteprima (finto)</h1><p><a id="entra" href="${vai}">Entra come ${UTENTE_PROVA.nome}</a></p>`);
  }
  if (p === "/stripe-finto") {
    const h = state.holds.get(url.searchParams.get("h"));
    if (!h) return send(res, 404, "<h1>Pagamento di prova non trovato</h1>");
    const back = `${SITE}/prenotazione/esito?h=${h.id}&t=${encodeURIComponent(h.token)}`;
    if (url.searchParams.get("fai") === "paga") {
      if (state.esito === "confermata") {
        const n = String(++state.counter).padStart(6, "0");
        Object.assign(h, { status: "confermato", code: h.siteTest ? `PROVA-${n.padStart(10, "0")}` : `WR-PROVA-${n}` });
      } else h.status = state.esito === "rimborsata" ? "rimborsato" : "scaduto";
      return send(res, 302, "", { location: `${back}&esito=ok` });
    }
    if (url.searchParams.get("fai") === "indietro") return send(res, 302, "", { location: `${back}&esito=annullato` });
    return send(res, 200, `<!doctype html><meta charset="utf-8"><title>Stripe finto</title><h1>Pagamento di prova</h1><p>Importo: ${(h.payNowCents / 100).toFixed(2)} € — nessun pagamento vero.</p><p><a id="paga" href="/stripe-finto?h=${h.id}&fai=paga">Paga (finto)</a> · <a id="indietro" href="/stripe-finto?h=${h.id}&fai=indietro">Torna indietro senza pagare</a></p>`);
  }

  if (!p.startsWith("/api/public/v1/")) return fail(res, 404, "not_found", "Risorsa inesistente");
  state.calls.push({ method: req.method, path: p, auth: req.headers.authorization === `Bearer ${KEY}`, idempotencyKey: req.headers["idempotency-key"] ?? null, ip: req.headers["cf-connecting-ip"] ?? null });
  if (req.headers.authorization !== `Bearer ${KEY}`) return fail(res, 401, "unauthorized", "Chiave non valida");
  const path = p.slice("/api/public/v1".length);
  const fisso = state.errori?.[path];
  if (fisso) return fail(res, fisso[1] ?? 422, fisso[0], `Errore di prova ${fisso[0]}`);

  // Accesso all'anteprima (§3ter).
  if (path === "/anteprima/chiave") return send(res, 200, { keys: [jwkPubblica] });
  if (path === "/anteprima/scambio" && req.method === "POST") {
    const v = state.codiciAnteprima.get(body?.codice);
    state.codiciAnteprima.delete(body?.codice);
    if (!v || v.scade < Date.now()) return fail(res, 400, "codice_non_valido", "Codice non valido");
    return send(res, 200, { gettone: firmaGettone(UTENTE_PROVA), scadenza: new Date(Date.now() + 28_800_000).toISOString(), ritorno: v.ritorno, utente: UTENTE_PROVA });
  }
  if (path === "/anteprima/verifica") return send(res, 200, { attivo: state.anteprimaAttivo && url.searchParams.get("utente") === UTENTE_PROVA.id });

  // (P7) Testo legale in vigore (contratto del gestionale del 14/12/2026): Markdown semplice, solo italiano.
  // {"legali": false} con /__prova/config = il gestionale non ha il testo (404): il sito usa quello di riserva.
  const legale = /^\/testi-legali\/([a-z]+)$/.exec(path);
  if (legale && req.method === "GET") {
    if (state.legali === false || !TESTI_LEGALI[legale[1]]) return fail(res, 404, "not_found", "Testo non trovato");
    const code = legale[1] === "termini" || legale[1] === "condizioni" ? "condizioni_breve" : legale[1];
    return send(res, 200, { tipo: legale[1], code, version: "0.9-prova", title: `Testo di prova (${legale[1]})`, status: "in_revisione", effectiveFrom: "2026-12-14", publishedAt: "2026-12-14T09:00:00.000Z", format: "markdown", body: TESTI_LEGALI[legale[1]], lang: "it", requestedLang: url.searchParams.get("lang") ?? "it", translated: false });
  }
  // (P6) Ricerca della prenotazione con numero ed email: risposta sempre uguale; Turnstile come per /bookings.
  if (path === "/prenotazioni/cerca" && req.method === "POST") {
    if (typeof body?.code !== "string" || typeof body?.email !== "string") return fail(res, 422, "invalid", "Dati non validi");
    if (state.turnstile && body.turnstileToken !== GETTONE_PROVA_TURNSTILE) return fail(res, 400, "turnstile_failed", "Verifica anti-robot non riuscita");
    state.ricerche.push({ code: body.code, email: body.email, lang: body.lang ?? null, ip: req.headers["cf-connecting-ip"] ?? null });
    return send(res, 202, { ok: true });
  }
  // (P12, 1.0.257) Richieste dal sito: stessi controlli del gestionale (forma semplificata).
  if (path === "/richieste" && req.method === "POST") {
    if (state.richiesteGiu) return fail(res, 503, "unavailable", "Servizio non disponibile");
    const b = body ?? {};
    const tipi = { aziende: ["companyName", "vatNumber", "branchId", "contactName", "phone", "rentalsPerMonth"], partner: ["contactName", "activity", "phone", "message"], mensile: ["branchId", "startDate", "categoryId", "contactName", "phone"], lavoro: ["contactName", "phone", "message"], contatti: ["contactName", "message"] };
    const obbl = tipi[b.kind];
    if (!obbl || b.acceptPrivacy !== true || typeof b.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) || obbl.some((k) => b[k] === undefined || b[k] === null || b[k] === "")) return fail(res, 422, "invalid_data", "Dati non validi");
    if (b.kind === "aziende" && !b.sdiCode && !b.pec) return fail(res, 422, "invalid_data", "Indica il codice SDI o la PEC");
    if (b.kind === "mensile" && !(Number.isInteger(b.durationMonths) && b.durationMonths >= 1 && b.durationMonths <= 36)) return fail(res, 422, "invalid_data", "Durata non valida");
    if (b.branchId && !branches.some((x) => x.id === b.branchId)) return fail(res, 422, "invalid_branch", "Sede non valida");
    if (b.categoryId && !categories.some((x) => x.id === b.categoryId)) return fail(res, 422, "invalid_category", "Categoria non valida");
    if (state.turnstile && b.turnstileToken !== GETTONE_PROVA_TURNSTILE) return fail(res, 400, "turnstile_failed", "Verifica anti-robot non riuscita");
    const code = `RS-2026-${String(++state.contaRichieste).padStart(6, "0")}`;
    state.richieste.push({ code, body: b, ip: req.headers["cf-connecting-ip"] ?? null });
    return send(res, 201, { ok: true, code, siteTest: state.siteTest });
  }
  // (P13, 1.0.257) Recensioni pubblicate dallo staff: di partenza nessuna (liste vuote).
  if (path === "/recensioni" && req.method === "GET") {
    const sede = url.searchParams.get("branchId");
    const r = state.recensioni ?? { summaries: [], reviews: [] };
    return send(res, 200, sede ? { summaries: r.summaries.filter((x) => x.branchId === sede), reviews: r.reviews.filter((x) => x.branchId === sede) } : r);
  }
  // (P8) Area riservata WeRent First (prompt 22.7): link per email, sessione nell'intestazione x-member-token.
  if (path === "/member/access" && req.method === "POST") {
    state.accessi.push({ email: body?.email ?? null });
    if (body?.email === CLIENTE_AREA.email) state.linkArea.set(`link-finto-${randomBytes(16).toString("hex")}`, body.email);
    return send(res, 200, { sent: true });
  }
  if (path === "/member/activate" && req.method === "POST") {
    const e = state.linkArea.get(body?.token);
    state.linkArea.delete(body?.token);
    if (!e) return fail(res, 404, "invalid_link", "Collegamento non valido o scaduto: chiedine uno nuovo");
    const sessione = `s.sessione-finta-${randomBytes(16).toString("hex")}`;
    state.sessioniArea.add(sessione);
    return send(res, 200, { session: sessione });
  }
  if (path.startsWith("/member/")) {
    const tok = req.headers["x-member-token"];
    if (!tok || !state.sessioniArea.has(tok)) return fail(res, 401, "member_auth", "Accesso all'area riservata scaduto: entra di nuovo dal collegamento");
    if (path === "/member/me") return send(res, 200, { name: CLIENTE_AREA.name, email: CLIENTE_AREA.email, level: null, label: null, daysThisYear: 2, daysLastYear: 0, next: null, benefits: [] });
    if (path === "/member/rentals") return send(res, 200, { rentals: NOLEGGI_AREA });
    if (path === "/member/invoices") return send(res, 200, { invoices: FATTURE_AREA });
    if (path === "/member/logout" && req.method === "POST") {
      state.sessioniArea.clear();
      return send(res, 200, { ok: true });
    }
  }

  if (path === "/config")
    return send(res, 200, { branches, categories, extras, protections, oneWay: [], rules: { ...rules, onlineBooking: { enabled: state.online, live: false, mode: "test" } }, turnstileSiteKey: state.turnstile, siteTest: state.siteTest, lang: url.searchParams.get("lang") ?? "it" });
  if (["/search", "/quote", "/bookings"].includes(path) && req.method === "POST") {
    const prob = problemaViaggio(body ?? {});
    if (prob) return fail(res, ...prob);
  }
  if (path === "/search")
    return send(res, 200, { results: categoriesFull.map((c) => (c.id === NON_DISPONIBILE ? { categoryId: c.id, code: c.code, available: false, reason: "not_available", quote: null, depositCents: c.depositCents } : { categoryId: c.id, code: c.code, available: true, reason: null, quote: quoteFor({ ...body, categoryId: c.id }), depositCents: c.depositCents })) });
  if ((path === "/quote" || path === "/bookings") && body?.couponCode && body.couponCode.toUpperCase() !== "PROVA10") return fail(res, 422, "invalid_coupon", `Coupon ${body.couponCode} non valido o scaduto`);
  if ((path === "/quote" || path === "/bookings") && body?.categoryId === NON_DISPONIBILE) return fail(res, 409, "not_available", "Nessun veicolo disponibile");
  if (path === "/quote") {
    const q = quoteFor(body);
    const pay = Math.round((q.totalCents * rules.advancePct) / 100);
    return send(res, 200, { available: true, quote: q, payNow: { amountCents: pay, full: false }, payAtPickupCents: q.totalCents - pay, depositCents: deposito(body) });
  }
  if (path === "/bookings" && req.method === "POST") {
    const key = String(req.headers["idempotency-key"] ?? "");
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return fail(res, 422, "idempotency_key_required", "Intestazione Idempotency-Key mancante o non valida");
    if (!state.online && !state.siteTest) return fail(res, 503, "online_bookings_off", "Prenotazione online non ancora attiva: chiamaci o scrivici");
    if (body.acceptTerms !== true || body.acceptPrivacy !== true) return fail(res, 422, "invalid", "Servono le due accettazioni");
    if (state.turnstile && body.turnstileToken !== GETTONE_PROVA_TURNSTILE) return fail(res, 400, "turnstile_failed", "Verifica anti-robot non riuscita");
    if (state.idempotency.has(key)) return send(res, 201, state.idempotency.get(key));
    const q = quoteFor(body);
    const pay = Math.round((q.totalCents * rules.advancePct) / 100);
    const h = { id: randomUUID(), token: `gettone-finto-${randomUUID()}`, status: "attivo", expiresAt: new Date(Date.now() + rules.holdMinutes * 60_000).toISOString(), totalCents: q.totalCents, payNowCents: pay, code: null, siteTest: state.siteTest, body };
    state.holds.set(h.id, h);
    state.bookings.push({ idempotencyKey: key, body });
    const out = { holdId: h.id, holdToken: h.token, state: "in_attesa_pagamento", expiresAt: h.expiresAt, statusUrl: `${SITE}/prenotazione/esito?h=${h.id}&t=${encodeURIComponent(h.token)}`, checkout: { url: `${ORIGINE}/stripe-finto?h=${h.id}`, expiresAt: h.expiresAt }, payNow: { amountCents: pay, full: false }, payAtPickupCents: q.totalCents - pay, totalCents: q.totalCents, depositCents: deposito(body), siteTest: state.siteTest };
    state.idempotency.set(key, out);
    return send(res, 201, out);
  }
  const hold = /^\/holds\/([0-9a-f-]{36})(\/pay|\/cancel)?$/.exec(path);
  if (hold) {
    const h = state.holds.get(hold[1]);
    const token = req.method === "GET" ? url.searchParams.get("t") : body?.t;
    if (!h || h.token !== token) return fail(res, 404, "not_found", "Prenotazione non trovata");
    if (!hold[2]) return send(res, 200, holdView(h));
    if (hold[2] === "/pay") return h.status === "attivo" ? send(res, 200, { checkout: { url: `${ORIGINE}/stripe-finto?h=${h.id}`, expiresAt: h.expiresAt }, amountCents: h.payNowCents }) : fail(res, 409, "hold_expired", "Il tempo per il pagamento è scaduto: rifai la prenotazione");
    if (h.status === "attivo") h.status = "annullato";
    return send(res, 200, { hold: holdView(h) });
  }
  // «La mia prenotazione» dal link di gestione (forma di GET /bookings/:code del gestionale).
  const manage = /^\/bookings\/([A-Za-z0-9-]+)(\/cancel)?$/.exec(path);
  if (manage && state.linkScaduto) return fail(res, 410, "link_expired", "Il link è scaduto: chiedine uno nuovo dalla pagina «Gestisci prenotazione»");
  if (manage) {
    const h = [...state.holds.values()].find((x) => x.code === manage[1]);
    const t = req.method === "GET" ? url.searchParams.get("t") : body?.t;
    if (!h || t !== "codice-di-gestione-finto-0001") return fail(res, 404, "not_found", "Prenotazione non trovata");
    const b = h.body;
    const sede = (id) => {
      const s = branches.find((x) => x.id === id) ?? branches[0];
      return { id: s.id, code: s.code, name: s.name, address: s.address, phone: s.phone };
    };
    const c = categories.find((x) => x.id === b.categoryId) ?? categories[0];
    const q = quoteFor(b);
    if (manage[2] && req.method === "POST") h.annullata = true;
    const view = {
      code: h.code, state: h.annullata ? "annullata" : "confermata", status: h.annullata ? "annullata" : "confermata",
      customer: { firstName: b.customer?.firstName ?? null, lastName: b.customer?.lastName ?? null, email: b.customer?.email ?? null },
      category: { code: c.code, name: c.name, exampleModels: c.exampleModels },
      pickup: { at: b.pickupAt, branch: sede(b.pickupBranchId), afterHours: false },
      return: { at: b.returnAt, branch: sede(b.returnBranchId), afterHours: false },
      protection: null, lines: q.lines,
      totalCents: h.totalCents, paidCents: h.annullata ? 0 : h.payNowCents, payAtPickupCents: h.annullata ? 0 : h.totalCents - h.payNowCents, depositCents: deposito(b),
      payment: null, paymentDueBy: null,
      cancellation: { possible: !h.annullata, free: true, penaltyCents: 0, refundCents: h.payNowCents, noticeHours: rules.cancellationNoticeHours }, cancelReason: h.annullata ? "Annullata dal cliente" : null,
      siteTest: h.siteTest,
    };
    if (manage[2]) return send(res, 200, { penaltyCents: 0, refundedCents: h.payNowCents, notRefundedCents: 0, booking: view });
    return send(res, 200, view);
  }
  return fail(res, 404, "not_found", "Risorsa inesistente");
}).listen(PORT, () => console.log(`Gestionale finto pronto sulla porta ${PORT}`));
