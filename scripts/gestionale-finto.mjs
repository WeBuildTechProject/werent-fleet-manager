// Gestionale FINTO per le prove locali della prenotazione nativa (nessun dato vero, nessun pagamento vero).
// Risponde come l'API /api/public/v1 descritta in werent-management-system/docs/werent/API-SITO.md e ha una pagina
// «Stripe finto» con due bottoni (paga / torna indietro). Tiene in memoria quello che riceve, per le verifiche.
//
//   node scripts/gestionale-finto.mjs            (porta 8099)
//   GET  /__prova/stato                          cosa ha ricevuto
//   POST /__prova/config  {"online": false}      spegne le prenotazioni online, {"esito": "rimborsata"} cambia l'esito
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT_FINTO ?? 8099);
const KEY = process.env.WERENT_API_KEY ?? "wr_prova_chiave-finta";
const SITE = process.env.SITO_URL ?? "http://localhost:3000";

const branches = [
  { id: "11111111-1111-4111-8111-111111111111", code: "CAG", name: "Cagliari Elmas Aeroporto", city: "Elmas", address: "Via di prova 1", phone: null, isAirport: true, afterHoursAvailable: false, afterHoursFeeCents: null, seasonStart: null, seasonEnd: null },
  { id: "22222222-2222-4222-8222-222222222222", code: "OLB", name: "Olbia Aeroporto", city: "Olbia", address: "Via di prova 2", phone: null, isAirport: true, afterHoursAvailable: false, afterHoursFeeCents: null, seasonStart: null, seasonEnd: null },
];
const categories = [
  { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", code: "ECONOMY", name: "Economy", description: "Auto di prova", exampleModels: "Modello di prova o simile", seats: 4, doors: 5, largeBags: 1, smallBags: 1, transmission: "manuale", fuelType: "benzina", isCommercial: false, minDriverAge: 21, protectionTier: 1, depositCents: 80000 },
  { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", code: "COMPATTE", name: "Compatte", description: "Auto di prova", exampleModels: "Altro modello di prova o simile", seats: 5, doors: 5, largeBags: 2, smallBags: 1, transmission: "manuale", fuelType: "benzina", isCommercial: false, minDriverAge: 21, protectionTier: 1, depositCents: 100000 },
];
const extras = [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", code: "SEGGIOLINO", name: "Seggiolino", pricing: "giorno", priceCents: 800, priceTier2Cents: null, maxPerRentalCents: 5600 }];
const protections = [{ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", code: "PLUS", name: "Protezione di prova", description: "Solo per le prove", dailyPriceCents: 1500, dailyPriceTier2Cents: null, deductibleNote: null, depositByCategory: {} }];

const state = { online: true, esito: "confermata", bookings: [], idempotency: new Map(), holds: new Map(), calls: [], counter: 0 };

const days = (b) => Math.max(1, Math.ceil((new Date(b.returnAt) - new Date(b.pickupAt)) / 86_400_000));
function quoteFor(b) {
  const d = days(b);
  const daily = b.categoryId === categories[1].id ? 6000 : 4000;
  const lines = [{ kind: "noleggio", code: null, label: `Noleggio ${d} giorni`, quantity: d, unitCents: daily, totalCents: d * daily }];
  for (const e of b.extras ?? []) if (e.quantity > 0) lines.push({ kind: "extra", code: "SEGGIOLINO", label: "Seggiolino", quantity: e.quantity * d, unitCents: 800, totalCents: Math.min(5600, 800 * d) * e.quantity });
  if (b.insurancePackageId) lines.push({ kind: "protezione", code: "PLUS", label: "Protezione di prova", quantity: d, unitCents: 1500, totalCents: 1500 * d });
  // Codice promo di prova: PROVA10 toglie il 10 % dal noleggio.
  if (b.couponCode && b.couponCode.toUpperCase() === "PROVA10") lines.push({ kind: "sconto", code: "PROVA10", label: "Coupon PROVA10 (10 %)", quantity: 1, unitCents: -Math.round(d * daily * 0.1), totalCents: -Math.round(d * daily * 0.1) });
  return { days: d, dailyRateCents: daily, lines, totalCents: lines.reduce((a, l) => a + l.totalCents, 0), afterHoursPickup: false, afterHoursReturn: false };
}
function holdView(h) {
  const live = h.status === "attivo" && new Date(h.expiresAt) > new Date();
  return {
    holdId: h.id,
    state: h.status === "confermato" ? "confermata" : h.status === "attivo" ? (live ? "in_attesa_pagamento" : "in_verifica") : h.status === "rimborsato" ? "rimborsata" : "non_riuscita",
    expiresAt: h.expiresAt,
    totalCents: h.totalCents,
    payNowCents: h.payNowCents,
    payment: live ? { url: `http://localhost:${PORT}/stripe-finto?h=${h.id}`, amountCents: h.payNowCents, expiresAt: h.expiresAt } : null,
    booking: h.code ? { code: h.code, manageToken: "codice-di-gestione-finto-0001", manageUrl: `${SITE}/prenotazione/${h.code}?t=codice-di-gestione-finto-0001` } : null,
  };
}

const send = (res, status, body, headers = {}) => {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "content-type": typeof body === "string" ? "text/html; charset=utf-8" : "application/json", ...headers });
  res.end(text);
};
const fail = (res, status, error, message) => send(res, status, { error, message });

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : null;
  const p = url.pathname;

  if (p === "/__prova/stato") return send(res, 200, { online: state.online, bookings: state.bookings, calls: state.calls, holds: [...state.holds.values()] });
  if (p === "/__prova/azzera" && req.method === "POST") {
    Object.assign(state, { online: true, esito: "confermata", bookings: [], calls: [], counter: 0 });
    state.idempotency.clear();
    state.holds.clear();
    return send(res, 200, { ok: true });
  }
  if (p === "/__prova/config" && req.method === "POST") {
    Object.assign(state, body);
    return send(res, 200, { ok: true });
  }
  if (p === "/stripe-finto") {
    const h = state.holds.get(url.searchParams.get("h"));
    if (!h) return send(res, 404, "<h1>Pagamento di prova non trovato</h1>");
    const back = `${SITE}/prenotazione/esito?h=${h.id}&t=${encodeURIComponent(h.token)}`;
    if (url.searchParams.get("fai") === "paga") {
      if (state.esito === "confermata") Object.assign(h, { status: "confermato", code: `WR-PROVA-${String(++state.counter).padStart(6, "0")}` });
      else h.status = state.esito === "rimborsata" ? "rimborsato" : "scaduto";
      return send(res, 302, "", { location: `${back}&esito=ok` });
    }
    if (url.searchParams.get("fai") === "indietro") return send(res, 302, "", { location: `${back}&esito=annullato` });
    return send(res, 200, `<!doctype html><meta charset="utf-8"><title>Stripe finto</title><h1>Pagamento di prova</h1><p>Importo: ${(h.payNowCents / 100).toFixed(2)} € — nessun pagamento vero.</p><p><a id="paga" href="/stripe-finto?h=${h.id}&fai=paga">Paga (finto)</a> · <a id="indietro" href="/stripe-finto?h=${h.id}&fai=indietro">Torna indietro senza pagare</a></p>`);
  }

  if (!p.startsWith("/api/public/v1/")) return fail(res, 404, "not_found", "Risorsa inesistente");
  state.calls.push({ method: req.method, path: p, auth: req.headers.authorization === `Bearer ${KEY}`, idempotencyKey: req.headers["idempotency-key"] ?? null });
  if (req.headers.authorization !== `Bearer ${KEY}`) return fail(res, 401, "unauthorized", "Chiave non valida");
  const path = p.slice("/api/public/v1".length);

  if (path === "/config") return send(res, 200, { branches, categories, extras, protections, oneWay: [], rules: { driverAgeMin: 21, driverAgeMax: 80, minLeadHours: 2, holdMinutes: 15, advancePct: 20, fullPaymentWithinDays: 7, cancellationNoticeHours: 48, cancellationMinPenaltyCents: 8000, onlineBooking: { enabled: state.online, live: false, mode: "test" } } });
  if (path === "/search") return send(res, 200, { results: categories.map((c) => ({ categoryId: c.id, code: c.code, available: true, reason: null, quote: quoteFor({ ...body, categoryId: c.id }), depositCents: c.depositCents })) });
  if ((path === "/quote" || path === "/bookings") && body?.couponCode && body.couponCode.toUpperCase() !== "PROVA10") return fail(res, 422, "invalid_coupon", `Coupon ${body.couponCode} non valido o scaduto`);
  if (path === "/quote") {
    const q = quoteFor(body);
    const pay = Math.round(q.totalCents * 0.2);
    return send(res, 200, { available: true, quote: q, payNow: { amountCents: pay, full: false }, payAtPickupCents: q.totalCents - pay, depositCents: 80000 });
  }
  if (path === "/bookings" && req.method === "POST") {
    const key = String(req.headers["idempotency-key"] ?? "");
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return fail(res, 422, "idempotency_key_required", "Intestazione Idempotency-Key mancante o non valida");
    if (!state.online) return fail(res, 503, "online_bookings_off", "Prenotazione online non ancora attiva: chiamaci o scrivici");
    if (body.acceptTerms !== true || body.acceptPrivacy !== true) return fail(res, 422, "invalid", "Servono le due accettazioni");
    if (state.idempotency.has(key)) return send(res, 201, state.idempotency.get(key));
    const q = quoteFor(body);
    const pay = Math.round(q.totalCents * 0.2);
    const h = { id: randomUUID(), token: `gettone-finto-${randomUUID()}`, status: "attivo", expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(), totalCents: q.totalCents, payNowCents: pay, code: null };
    state.holds.set(h.id, h);
    state.bookings.push({ idempotencyKey: key, body });
    const out = { holdId: h.id, holdToken: h.token, state: "in_attesa_pagamento", expiresAt: h.expiresAt, statusUrl: `${SITE}/prenotazione/esito?h=${h.id}&t=${encodeURIComponent(h.token)}`, checkout: { url: `http://localhost:${PORT}/stripe-finto?h=${h.id}`, expiresAt: h.expiresAt }, payNow: { amountCents: pay, full: false }, payAtPickupCents: q.totalCents - pay, totalCents: q.totalCents, depositCents: 80000 };
    state.idempotency.set(key, out);
    return send(res, 201, out);
  }
  const hold = /^\/holds\/([0-9a-f-]{36})(\/pay|\/cancel)?$/.exec(path);
  if (hold) {
    const h = state.holds.get(hold[1]);
    const token = req.method === "GET" ? url.searchParams.get("t") : body?.t;
    if (!h || h.token !== token) return fail(res, 404, "not_found", "Prenotazione non trovata");
    if (!hold[2]) return send(res, 200, holdView(h));
    if (hold[2] === "/pay") return h.status === "attivo" ? send(res, 200, { checkout: { url: `http://localhost:${PORT}/stripe-finto?h=${h.id}`, expiresAt: h.expiresAt }, amountCents: h.payNowCents }) : fail(res, 409, "hold_expired", "Il tempo per il pagamento è scaduto: rifai la prenotazione");
    if (h.status === "attivo") h.status = "annullato";
    return send(res, 200, { hold: holdView(h) });
  }
  // «La mia prenotazione» dal link di gestione (forma di GET /bookings/:code del gestionale).
  const manage = /^\/bookings\/([A-Za-z0-9-]+)$/.exec(path);
  if (manage && req.method === "GET") {
    const h = [...state.holds.values()].find((x) => x.code === manage[1]);
    if (!h || url.searchParams.get("t") !== "codice-di-gestione-finto-0001") return fail(res, 404, "not_found", "Prenotazione non trovata");
    const br = { id: branches[0].id, code: "CAG", name: branches[0].name, address: branches[0].address, phone: null };
    return send(res, 200, {
      code: h.code, state: "confermata", status: "confermata",
      customer: { firstName: "Giulia", lastName: "Prova", email: "giulia.prova@example.test" },
      category: { code: "ECONOMY", name: "Economy", exampleModels: "Modello di prova o simile" },
      pickup: { at: new Date(Date.now() + 20 * 86_400_000).toISOString(), branch: br, afterHours: false },
      return: { at: new Date(Date.now() + 23 * 86_400_000).toISOString(), branch: br, afterHours: false },
      protection: null, lines: [{ kind: "noleggio", code: null, label: "Noleggio 3 giorni", quantity: 3, unitCents: 4000, totalCents: 12000 }],
      totalCents: h.totalCents, paidCents: h.payNowCents, payAtPickupCents: h.totalCents - h.payNowCents, depositCents: 80000,
      payment: null, paymentDueBy: null,
      cancellation: { possible: true, free: true, penaltyCents: 0, refundCents: h.payNowCents, noticeHours: 48 }, cancelReason: null,
    });
  }
  if (path.startsWith("/bookings/")) return fail(res, 404, "not_found", "Prenotazione non trovata");
  return fail(res, 404, "not_found", "Risorsa inesistente");
}).listen(PORT, () => console.log(`Gestionale finto pronto sulla porta ${PORT}`));
