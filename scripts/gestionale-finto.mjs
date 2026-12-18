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
//        {"sedi": {"OLB": {"closedDays": ["2027-01-20"]}}}  (16/12/2026) campi delle sedi cambiati solo in /config
//        {"categoriaNuova": true}                (16/12/2026) la pagina della prenotazione riceve una categoria senza foto
//        {"esito": "rimborsata"}                 esito del pagamento finto (confermata | rimborsata | non_riuscita)
//        {"siteTest": true}                      chiave di prova dell'anteprima: codici PROVA-…
//        {"turnstile": "1x00000000000000000000AA"}  chiave pubblica di prova di Cloudflare: il gettone finto
//                                                «XXXX.DUMMY.TOKEN.XXXX» passa, gli altri no
//        {"errori": {"/bookings": ["sandbox_live_payments", 503]}}  errore fisso su una chiamata
//        {"ritardo": {"/search": 4000}}       risposta in ritardo (millisecondi) su una chiamata
//        {"anteprimaAttivo": false}              /anteprima/verifica risponde {"attivo": false}
//        {"funzioni": {"reports": true, "monthlyPrices": true}}  gestionale dalla 1.0.264 con le due funzioni accese
//                                                (false = spente); senza, come uno più vecchio: niente features né change
//        {"cambioProblema": "price_by_office"}   cambio date senza prezzo; {"cambioPieno": true} nessun posto
//        {"legali": false}                       /testi-legali/:tipo risponde 404 (il sito usa i testi di riserva)
//        {"recensioni": {"summaries": [...], "reviews": [...]}}  recensioni pubblicate (di partenza nessuna)
//        {"richiesteGiu": true}                  /richieste risponde 503 (il sito mostra l'errore con booking@)
//        {"linkScaduto": true}                   GET /bookings/:code risponde 410 link_expired
//        {"motivo": "Età minima 23 anni"}        frase di /search per la categoria non disponibile (come nel vero, in italiano)
//        {"ultimaAuto": true}                    una sola auto per categoria: un blocco aperto la occupa (anche a chi l'ha aperto)
//        {"chiusuraIncerta": true}               /holds/:id/cancel risponde 409 payment_in_progress (Stripe non è sicuro)
//        {"motivoTutte": true}                   quel motivo per tutte le categorie (sede chiusa, fuori orario, durata minima)
//        {"motivoCodice": ["driver_age_category", 23]}  reasonCode e reasonValue di /search (gestionale dalla 1.0.267)
//                                                 terzo valore "pickup"/"return": reasonLeg (dalla 1.0.268)
//        {"chiusoCodice": "iniziata"}            GET /checkin/:code chiuso con closedReasonCode (dalla 1.0.268)
//        {"mismatch": 1}                         i prossimi n invii con chiave rispondono 422 idempotency_mismatch
//        {"cambioBlocco": "broker"}              change.reason di GET /bookings/:code
//        {"prima269": true}                      gestionale prima della 1.0.269: annullo senza motivo e sempre possibile, niente
//                                                giorni minimi degli extra, conducente doppio spostato senza errore
//        {"annulloBlocco": "broker"}             annullo rifiutato: cancellation.reason e 409 not_cancellable (1.0.269);
//                                                iniziata | consegnata | broker | stato
//        {"franchigie271": true}                 franchigie per il cliente e prenotazione rifiutata senza protezione (1.0.271); con
//                                              {"senzaProtezioni": true} l'elenco è vuoto, come con le caselle non compilate
//        {"annulloInCorso": 2}                  409 cancel_in_progress all'annullo; dopo n letture risulta annullata (1.0.270)
//        {"etaCategoria": 23}                    età minima della categoria nel check-in: 422 driver_age_category (1.0.269)
//        {"righeConCodice": true}                GET /bookings/:code manda il code delle righe (gestionale dalla 1.0.267)
//   GET  /api/public/v1/testi-legali/:tipo       (P7, 1.0.257) testo legale di prova: { …, version, body, status }
//   POST /api/public/v1/prenotazioni/cerca       (P6, 1.0.257) numero + email: sempre 202 {"ok": true}
//   POST /api/public/v1/richieste                (P12, 1.0.257) 201 {"ok": true, "code": "RS-…", "siteTest"}
//   GET  /api/public/v1/recensioni               (P13, 1.0.257) quelle di {"recensioni"}; di partenza liste vuote
//   /api/public/v1/member/*                      (P8, 1.0.259 §3quinquies) area cliente: codice via email, password,
//                                                passkey, registrazione, profilo, documenti, noleggi, fatture e PDF;
//                                                resta il vecchio link (access, activate)
//   /api/public/v1/checkin/:code                 (P11, 1.0.259) check-in online: stato, conducenti, documenti, firma
//        {"passkey": true}                       passkey accese (di partenza 503 passkeys_unavailable); la verifica
//                                                è finta: accetta qualunque risposta del browser
//        {"condizioni": false}                   check-in senza condizioni pubblicate (terms null, 409 no_legal_text)
//        {"versioneCondizioni": "1.0-prova"}     condizioni cambiate: chi ne accetta un'altra versione ha 409 terms_changed
//        {"caricamentiMax": 0}                   limite giornaliero dei file raggiunto (429 too_many_uploads, di partenza 20)
//        {"accountCambiato": "tieni"}            (1.0.261) la prossima chiamata di accesso, registrazione, password o passkey
//                                                risponde 409 account_changed; "chiudi" chiude anche le sessioni
//        {"conducenteCambiato": true}            (1.0.261) il prossimo caricamento del check-in trova un'altra persona al posto
//                                                n: 409 driver_changed, conducente nuovo e foto di prima tolte
//        {"siteTest": true, "passkeyAltrove": true}  passkey del sito vero: dall'anteprima non si tolgono (409, 1.0.260)
//        {"siteTest": true}                      registrazione senza account, check-in 409 site_test_checkin e password,
//                                                profilo e documenti dell'area 409 site_test_member_write
//        {"errori": {"/member/logout": ["unreachable", 503]}}  uscita non confermata dal gestionale
//   GET  /__prova/link-accesso?email=…           ultimo link di accesso «mandato» a quell'email (al posto dell'email)
//   GET  /__prova/codice?email=…                 ultimo codice di 6 cifre «mandato» a quell'email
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
const cat = (id, code, name, models, seats, transmission, isCommercial, daily, deposit) => ({ id, code, name, description: "Categoria di prova", exampleModels: models, seats, doors: isCommercial ? 3 : 5, largeBags: isCommercial ? null : 2, smallBags: isCommercial ? null : 1, transmission, fuelType: "benzina", isCommercial, minDriverAge: 21, protectionTier: code === "FURGONE_L2" ? 2 : 1, depositCents: deposit, _daily: daily });
const categoriesFull = [
  cat("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "ECONOMY", "Economy", "Modello piccolo di prova o simile", 4, "manuale", false, 4000, 80000),
  cat("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "COMPATTE", "Compatte", "Modello medio di prova o simile", 5, "manuale", false, 6000, 100000),
  cat("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", "FAM_AUT", "Familiare automatica", "Modello familiare di prova o simile", 5, "automatico", false, 8000, 120000),
  cat("ffffffff-ffff-4fff-8fff-ffffffffffff", "FURGONE_L2", "Furgone L2", "Furgone di prova o simile", 3, "manuale", true, 9000, 150000),
];
const categories = categoriesFull.map(({ _daily, ...c }) => c);
const NON_DISPONIBILE = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const extras = [
  { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", code: "SEGGIOLINO", name: "Seggiolino (prova)", pricing: "giorno", priceCents: 800, priceTier2Cents: null, maxPerRentalCents: 5600, maxQuantity: 3, minChargeDays: 3, maxChargeDays: null },
  { id: "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2", code: "GUIDATORE", name: "Guidatore aggiuntivo (prova)", pricing: "noleggio", priceCents: 2500, priceTier2Cents: 3500, maxPerRentalCents: null, maxQuantity: 1, minChargeDays: null, maxChargeDays: null },
];
const perCategoria = (prezzo, danni, furto) => categoriesFull.map((c) => ({ categoryId: c.id, dailyPriceCents: prezzo, damageDeductibleCents: danni, theftDeductibleCents: furto, depositCents: c.depositCents }));
const protections = [
  { id: "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0", code: "NESSUNA", name: "Nessuna", description: "Franchigia piena (prova).", dailyPriceCents: 0, dailyPriceTier2Cents: null, deductibleNote: null, depositByCategory: {}, recommended: false, coveredDamages: [], excludedDamages: ["Pneumatici"], byCategory: perCategoria(0, 150000, 200000) },
  { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", code: "PLUS", name: "Protezione di prova", description: "Solo per le prove.", dailyPriceCents: 1500, dailyPriceTier2Cents: null, deductibleNote: "zero sui danni (testo di prova)", depositByCategory: {}, recommended: true, coveredDamages: ["Carrozzeria"], excludedDamages: ["Pneumatici"], byCategory: perCategoria(1500, 30000, 50000) },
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

// (1.0.259) Prenotazione del cliente di prova aperta al check-in, con il gettone del link «Gestisci».
const CODICE_AREA = "WR-PROVA-900001";
const GETTONE_AREA = "gettone-di-gestione-area-0001";
const GETTONE_GESTIONE = "codice-di-gestione-finto-0001";
const PRENOTAZIONE_AREA = { pickupAt: "2027-03-01T09:00:00.000Z", returnAt: "2027-03-05T09:00:00.000Z", pickupBranchId: "11111111-1111-4111-8111-111111111111", returnBranchId: "11111111-1111-4111-8111-111111111111", categoryId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", extras: [] };
const DICHIARAZIONI = [
  { key: "condizioni", title: "Condizioni generali", text: "Dichiarazione di prova: ho letto le condizioni.", required: true },
  { key: "multe", title: "Multe e pedaggi", text: "Dichiarazione di prova: spese di gestione di 30,00 € per ogni multa.", required: true },
  { key: "offerte", title: "Comunicazioni", text: "Dichiarazione di prova facoltativa.", required: false },
];
const FACOLTATIVI = ["birthPlace", "nationality", "email", "phone", "licenseCategory", "licenseIssuedOn", "idDocumentIssuedBy", "idDocumentIssuedOn", "residenceAddress", "residenceCountry"];
const TIPI_DOC = ["patente_fronte", "patente_retro", "documento_fronte", "documento_retro"];
const areaIniziale = () => ({
  codici: new Map(),
  passwords: new Map(),
  sessioni: new Map(),
  clienti: new Map([["cliente.prova@example.test", { firstName: "Cliente", lastName: "Di Prova" }]]),
  profili: new Map(),
  documenti: [],
  passkey: [],
  checkin: new Map(),
});

const iniziale = () => ({ sedi: null, categoriaNuova: false, ultimaAuto: false, chiusuraIncerta: false, funzioni: null, soccorso: null, segnalazioni: [], cambi: new Map(), cambioProblema: null, cambioPieno: false, ritardo: {}, motivo: "Esaurita per queste date", motivoCodice: null, motivoTutte: false, prima269: false, annulloBlocco: null, franchigie271: false, senzaProtezioni: false, annulloInCorso: 0, inAnnullo: new Set(), annullate: new Set(), etaCategoria: null, righeConCodice: false, passkey: false, condizioni: true, versioneCondizioni: "0.9-prova", caricamentiMax: 20, caricati: [], codiciMandati: [], online: true, esito: "confermata", siteTest: false, turnstile: null, errori: {}, anteprimaAttivo: true, legali: true, recensioni: { summaries: [], reviews: [] }, richiesteGiu: false, linkScaduto: false, bookings: [], calls: [], ricerche: [], richieste: [], accessi: [], counter: 0, contaRichieste: 0 });

// (P8) Area riservata di prova: un solo cliente inventato, con due noleggi e una fattura inventati.
const CLIENTE_AREA = { email: "cliente.prova@example.test", name: "Cliente Di Prova" };
const noleggiArea = (lang) => {
  const nomi = lang === "it" ? ["Cagliari Elmas Aeroporto (prova)", "Compatte"] : ["Cagliari Elmas Airport (test)", "Compact"];
  const gestisci = `${SITE}/prenotazione/${CODICE_AREA}?t=${GETTONE_AREA}`;
  return [
    { code: CODICE_AREA, status: "confermata", pickupAt: PRENOTAZIONE_AREA.pickupAt, returnAt: PRENOTAZIONE_AREA.returnAt, totalCents: 24000, days: 4, pickupBranchName: nomi[0], returnBranchName: nomi[0], branchName: nomi[0], categoryCode: "COMPATTE", categoryName: nomi[1], manageUrl: gestisci, checkinUrl: `${SITE}/checkin/${CODICE_AREA}?t=${GETTONE_AREA}`, linkExpiresAt: new Date(Date.now() + 1_800_000).toISOString() },
    { code: "WR-PROVA-900000", status: "chiusa", pickupAt: "2026-08-10T08:00:00.000Z", returnAt: "2026-08-12T08:00:00.000Z", totalCents: 12000, days: 2, pickupBranchName: nomi[0], returnBranchName: "Olbia Aeroporto (prova)", branchName: nomi[0], categoryCode: "ECONOMY", categoryName: "Economy", manageUrl: null, checkinUrl: null, linkExpiresAt: null },
  ];
};
const FATTURE_AREA = [{ id: "f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0", number: "PROVA/2026/1", issueDate: "2026-08-12", totalCents: 12000, status: "emessa" }];

// (P7) Testi legali di PROVA (inventati, nessun valore legale), per vedere la resa del Markdown semplice.
const TESTI_LEGALI = Object.fromEntries(
  ["privacy", "cookie", "termini", "condizioni"].map((tipo) => [
    tipo,
    `# Testo di prova (${tipo})\n\nQuesto è un testo **inventato** per le prove del sito: non ha valore legale.\n\n## A. Prima sezione\n\n### A.1 Prima clausola\n\nUn paragrafo con un [collegamento](https://www.example.com) e un *corsivo*.\n\n- prima voce\n- seconda voce\n\n1. primo passo\n2. secondo passo\n\n### A.10 Clausola con l'ancora\n\nTesto della clausola. Un collegamento non ammesso resta testo: [prova](javascript:alert(1)).`,
  ]),
);
const state = { ...iniziale(), area: areaIniziale(), idempotency: new Map(), holds: new Map(), codiciAnteprima: new Map(), linkArea: new Map(), sessioniArea: new Set() };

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
const ETA_FINTA = [{ minAge: 21, maxAge: 24, dailyCents: 1000, maxPerRentalCents: null }];
function quoteFor(b) {
  const d = days(b);
  const c = categoriesFull.find((x) => x.id === b.categoryId) ?? categoriesFull[0];
  const daily = c._daily;
  const lines = [{ kind: "noleggio", code: "noleggio", label: `Noleggio ${d} giorni`, quantity: d, unitCents: daily, totalCents: d * daily }];
  for (const e of b.extras ?? []) {
    const x = extras.find((y) => y.id === e.extraId);
    if (!x || !(e.quantity > 0)) continue;
    const prezzo = c.protectionTier === 2 ? (x.priceTier2Cents ?? x.priceCents) : x.priceCents; // come pricing.ts
    const unit = x.pricing === "giorno" ? Math.min(x.maxPerRentalCents ?? Infinity, prezzo * Math.max(state.prima269 ? 0 : (x.minChargeDays ?? 0), Math.min(d, x.maxChargeDays ?? d))) : prezzo;
    lines.push({ kind: "extra", code: x.code, label: x.name, quantity: e.quantity, unitCents: unit, totalCents: unit * e.quantity });
  }
  // {"eta": true} con /__prova/config: supplemento per i conducenti da 21 a 24 anni (come il gestionale dalla 1.0.281).
  if (state.eta && b.driverAge != null && !b.driverBirthDate && b.driverAge >= ETA_FINTA[0].minAge && b.driverAge <= ETA_FINTA[0].maxAge)
    lines.push({ kind: "supplemento_eta", code: "eta", label: "Supplemento giovane conducente (prova)", quantity: d, unitCents: ETA_FINTA[0].dailyCents, totalCents: ETA_FINTA[0].dailyCents * d });
  const p = protections.find((x) => x.id === b.insurancePackageId);
  if (p && p.dailyPriceCents > 0) lines.push({ kind: "protezione", code: "protezione", label: `Protezione ${p.name}`, quantity: d, unitCents: p.dailyPriceCents, totalCents: p.dailyPriceCents * d });
  // Codice promo di prova: PROVA10 toglie il 10 % dal noleggio.
  if (b.couponCode && b.couponCode.toUpperCase() === "PROVA10") lines.push({ kind: "sconto", code: "sconto_coupon", label: "Coupon PROVA10 (10 %)", quantity: 1, unitCents: -Math.round(d * daily * 0.1), totalCents: -Math.round(d * daily * 0.1) });
  return { days: d, dailyRateCents: daily, lines, totalCents: lines.reduce((a, l) => a + l.totalCents, 0), afterHoursPickup: false, afterHoursReturn: false };
}
/** Con {"ultimaAuto": true}: un blocco aperto e non scaduto di quella categoria, o una prenotazione, occupa l'unica auto. */
const occupata = (id) => state.ultimaAuto && [...state.holds.values()].some((h) => h.body.categoryId === id && (h.status === "confermato" || (h.status === "attivo" && new Date(h.expiresAt) > new Date())));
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
  const pezzi = [];
  for await (const chunk of req) pezzi.push(chunk);
  const grezzo = Buffer.concat(pezzi);
  // (1.0.259) I file dell'area cliente e del check-in arrivano come corpo binario, non in JSON.
  const binario = /^(image\/|application\/(pdf|octet-stream))/.test(req.headers["content-type"] ?? "");
  let body = null;
  if (!binario)
    try {
      body = grezzo.length ? JSON.parse(grezzo.toString("utf8")) : null;
    } catch {
      return fail(res, 400, "invalid", "Corpo non valido");
    }
  const p = url.pathname;

  if (p === "/__prova/codice") {
    const v = state.area.codici.get(url.searchParams.get("email"));
    return v ? send(res, 200, { code: v.code, purpose: v.purpose }) : fail(res, 404, "not_found", "Nessun codice");
  }
  if (p === "/__prova/annulla-blocco") {
    const h = state.holds.get(url.searchParams.get("h"));
    if (h) h.status = "annullato";
    return send(res, 200, { ok: !!h });
  }
  // Ora di scadenza passata, ma il giro dei blocchi scaduti non è ancora passato: stato «in_verifica».
  if (p === "/__prova/scade-blocco") {
    const h = state.holds.get(url.searchParams.get("h"));
    if (h) h.expiresAt = new Date(Date.now() - 1000).toISOString();
    return send(res, 200, { ok: !!h });
  }
  if (p === "/__prova/stato") return send(res, 200, { caricati: state.caricati, codiciMandati: state.codiciMandati, checkin: [...state.area.checkin.entries()].map(([k, v]) => [k, { ...v, documenti: v.documenti.length }]), profili: [...state.area.profili.entries()], online: state.online, siteTest: state.siteTest, bookings: state.bookings, calls: state.calls, ricerche: state.ricerche, richieste: state.richieste, accessi: state.accessi, holds: [...state.holds.values()], segnalazioni: state.segnalazioni.map(({ impronte, ...r }) => ({ ...r, foto: impronte.length })), cambi: [...state.cambi.entries()] });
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
    state.area = areaIniziale();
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
  if (state.ritardo?.[path]) await new Promise((f) => setTimeout(f, state.ritardo[path]));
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
  // (1.0.259, §3quinquies) Area cliente: codice via email, password, passkey, registrazione (dati inventati).
  const A = state.area;
  const email = String(body?.email ?? "").trim().toLowerCase();
  const turnstileNo = () => state.turnstile && body?.turnstileToken !== GETTONE_PROVA_TURNSTILE;
  const nuovaSessione = (e) => {
    const x = `s.sessione-finta-${randomBytes(16).toString("hex")}`;
    A.sessioni.set(x, e);
    state.sessioniArea.add(x);
    return x;
  };
  const mandaCodice = (purpose, extra = {}) => {
    const code = String(100000 + Math.floor(Math.random() * 900000));
    A.codici.set(email, { code, purpose, scade: Date.now() + 600_000, tentativi: 0, ...extra });
    state.codiciMandati.push({ email, purpose, lang: body?.lang ?? null });
  };
  const usaCodice = (purpose) => {
    const c = A.codici.get(email);
    if (!c || c.purpose !== purpose || c.scade < Date.now() || ++c.tentativi > 5 || c.code !== body?.code) return null;
    A.codici.delete(email);
    return c;
  };
  if (state.accountCambiato && req.method === "POST" && ["/member/codice/verifica", "/member/password/login", "/member/password/reimposta", "/member/password", "/member/registrazione/verifica", "/member/passkey/accesso", "/member/passkey/registrazione"].includes(path)) {
    if (state.accountCambiato === "chiudi") {
      A.sessioni.clear();
      state.sessioniArea.clear();
    }
    state.accountCambiato = null;
    return fail(res, 409, "account_changed", "I dati di accesso sono appena cambiati: riprova");
  }
  if (path === "/member/codice" && req.method === "POST") {
    if (turnstileNo()) return fail(res, 400, "turnstile_failed", "Verifica anti-robot non riuscita");
    if (A.clienti.has(email)) mandaCodice(body?.purpose === "password" ? "password" : "accesso");
    return send(res, 202, { ok: true });
  }
  if (path === "/member/codice/verifica" && req.method === "POST") {
    if (!usaCodice("accesso")) return fail(res, 400, "invalid_code", "Codice non valido o scaduto");
    return send(res, 200, { session: nuovaSessione(email) });
  }
  if (path === "/member/password/login" && req.method === "POST") {
    if (turnstileNo()) return fail(res, 400, "turnstile_failed", "Verifica anti-robot non riuscita");
    if (!A.passwords.has(email) || A.passwords.get(email) !== body?.password) return fail(res, 401, "invalid_credentials", "Email o password non corrette");
    return send(res, 200, { session: nuovaSessione(email) });
  }
  // Con la chiave di prova l'area si guarda soltanto: la password dimenticata si ferma prima del codice, il resto dopo
  // il controllo della sessione, come nel gestionale.
  const soloLettura = () => fail(res, 409, "site_test_member_write", "Dall'anteprima l'area cliente si guarda soltanto: password, profilo e documenti non si cambiano");
  if (path === "/member/password/reimposta" && req.method === "POST") {
    if (state.siteTest) return soloLettura();
    if (String(body?.password ?? "").length < 12 || String(body?.password).toLowerCase() === email) return fail(res, 422, "weak_password", "Password troppo debole");
    if (!usaCodice("password")) return fail(res, 400, "invalid_code", "Codice non valido o scaduto");
    A.passwords.set(email, body.password);
    return send(res, 200, { session: nuovaSessione(email) });
  }
  if (path === "/member/registrazione" && req.method === "POST") {
    if (turnstileNo()) return fail(res, 400, "turnstile_failed", "Verifica anti-robot non riuscita");
    if (body?.acceptPrivacy !== true || !body?.firstName || !body?.lastName || !/^[^\s@]+@[^\s@]+$/.test(email)) return fail(res, 422, "invalid_data", "Dati non validi");
    mandaCodice("registrazione", { firstName: body.firstName, lastName: body.lastName, marketing: body.marketingConsent === true });
    return send(res, 202, { ok: true });
  }
  if (path === "/member/registrazione/verifica" && req.method === "POST") {
    const c = usaCodice("registrazione");
    if (!c) return fail(res, 400, "invalid_code", "Codice non valido o scaduto");
    if (state.siteTest) return send(res, 200, { created: false, siteTest: true, session: null });
    const nuovo = !A.clienti.has(email);
    if (nuovo) A.clienti.set(email, { firstName: c.firstName, lastName: c.lastName, marketing: c.marketing });
    return send(res, nuovo ? 201 : 200, { created: nuovo, siteTest: false, session: nuovaSessione(email) });
  }
  if (path === "/member/passkey/accesso/opzioni" && req.method === "POST") {
    if (!state.passkey) return fail(res, 503, "passkeys_unavailable", "Accesso con passkey non ancora disponibile");
    return send(res, 200, { options: { challenge: randomBytes(32).toString("base64url"), rpId: new URL(SITE).hostname, allowCredentials: [], timeout: 60000, userVerification: "preferred" } });
  }
  if (path === "/member/passkey/accesso" && req.method === "POST") {
    if (!state.passkey) return fail(res, 503, "passkeys_unavailable", "Accesso con passkey non ancora disponibile");
    return A.passkey.length ? send(res, 200, { session: nuovaSessione(CLIENTE_AREA.email) }) : fail(res, 400, "invalid_passkey", "Passkey non riconosciuta");
  }
  if (path.startsWith("/member/")) {
    const tok = req.headers["x-member-token"];
    const chi = A.sessioni.get(tok) ?? (state.sessioniArea.has(tok) ? CLIENTE_AREA.email : null);
    if (!tok || !chi) return fail(res, 401, "member_auth", "Accesso all'area riservata scaduto: entra di nuovo dal collegamento");
    const cliente = A.clienti.get(chi) ?? { firstName: "Cliente", lastName: "Di Prova" };
    if (state.siteTest && ((req.method === "POST" && ["/member/password", "/member/documenti"].includes(path)) || (req.method === "PATCH" && path === "/member/profilo"))) return soloLettura();
    const profilo = A.profili.get(chi) ?? { phone: "+39 000 000 0100", language: "it", address: { line: "Via Inventata 1", postalCode: "09100", city: "Cagliari", province: "CA", country: "IT" }, marketing: cliente.marketing === true };
    if (path === "/member/me") return send(res, 200, { name: `${cliente.firstName} ${cliente.lastName}`, email: chi, level: null, label: null, daysThisYear: 2, daysLastYear: 0, next: null, benefits: [] });
    if (path === "/member/rentals") return send(res, 200, { rentals: chi === CLIENTE_AREA.email ? noleggiArea(url.searchParams.get("lang") === "it" || !url.searchParams.get("lang") ? "it" : "en") : [] });
    if (path === "/member/invoices") return send(res, 200, { invoices: chi === CLIENTE_AREA.email ? FATTURE_AREA : [] });
    const pdf = /^\/member\/invoices\/([0-9a-f-]{36})\/pdf$/.exec(path);
    if (pdf) {
      if (chi !== CLIENTE_AREA.email || pdf[1] !== FATTURE_AREA[0].id) return fail(res, 404, "not_found", "Fattura non trovata");
      res.writeHead(200, { "content-type": "application/pdf", "cache-control": "private, no-store", "content-disposition": 'attachment; filename="PROVA_2026_1.pdf"' });
      return res.end(Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"));
    }
    if (path === "/member/metodi") return send(res, 200, { email: chi, password: { set: A.passwords.has(chi), setAt: A.passwords.has(chi) ? "2026-12-15T09:00:00.000Z" : null }, passkeys: A.passkey.length, passkeysAvailable: state.passkey });
    if (path === "/member/password" && req.method === "POST") {
      if (A.passwords.has(chi) && !body?.currentPassword) return fail(res, 403, "current_password_required", "Serve la password attuale");
      if (A.passwords.has(chi) && A.passwords.get(chi) !== body.currentPassword) return fail(res, 403, "invalid_password", "Password attuale sbagliata");
      if (String(body?.password ?? "").length < 12) return fail(res, 422, "weak_password", "Password troppo debole");
      A.passwords.set(chi, body.password);
      for (const [k, v] of A.sessioni) if (v === chi) A.sessioni.delete(k);
      return send(res, 200, { session: nuovaSessione(chi) });
    }
    if (path === "/member/passkey" && req.method === "GET") return send(res, 200, { passkeys: A.passkey });
    if (path === "/member/passkey/registrazione/opzioni") {
      if (!state.passkey) return fail(res, 503, "passkeys_unavailable", "Accesso con passkey non ancora disponibile");
      return send(res, 200, { options: { challenge: randomBytes(32).toString("base64url"), rp: { id: new URL(SITE).hostname, name: "We Rent" }, user: { id: Buffer.from(chi).toString("base64url"), name: chi, displayName: `${cliente.firstName} ${cliente.lastName}` }, pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], timeout: 60000, attestation: "none", authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" }, excludeCredentials: [] } });
    }
    if (path === "/member/passkey/registrazione" && req.method === "POST") {
      if (!state.passkey) return fail(res, 503, "passkeys_unavailable", "Accesso con passkey non ancora disponibile");
      const k = { id: randomUUID(), name: body?.name ?? null, rpId: new URL(SITE).hostname, createdAt: new Date().toISOString(), lastUsedAt: null, revokedAt: null };
      A.passkey.push(k);
      return send(res, 201, k);
    }
    const togli = /^\/member\/passkey\/([0-9a-f-]{36})$/.exec(path);
    if (togli && req.method === "DELETE") {
      // (1.0.260) Dall'anteprima si tolgono solo le passkey del dominio dell'anteprima.
      const k = A.passkey.find((x) => x.id === togli[1]);
      if (state.siteTest && k && (state.passkeyAltrove || k.rpId !== new URL(SITE).hostname)) return soloLettura();
      A.passkey = A.passkey.filter((k) => k.id !== togli[1]);
      return send(res, 200, { ok: true });
    }
    if (path === "/member/profilo") {
      if (req.method === "PATCH") {
        const ammessi = ["phone", "language", "addressLine", "postalCode", "city", "province", "country", "marketingConsent"];
        if (!body || Object.keys(body).some((k) => !ammessi.includes(k))) return fail(res, 422, "invalid_data", "Campo non modificabile");
        const a = { ...profilo.address };
        if ("addressLine" in body) a.line = body.addressLine;
        for (const k of ["postalCode", "city", "province", "country"]) if (k in body) a[k] = body[k];
        A.profili.set(chi, { ...profilo, ...("phone" in body ? { phone: body.phone } : {}), ...(body.language ? { language: body.language } : {}), address: a, ...("marketingConsent" in body ? { marketing: body.marketingConsent } : {}) });
      }
      const x = A.profili.get(chi) ?? profilo;
      return send(res, 200, { kind: "privato", firstName: cliente.firstName, lastName: cliente.lastName, companyName: null, email: chi, phone: x.phone, language: x.language, address: x.address, consents: { privacyNoticeAt: "2026-08-10T08:00:00.000Z", marketing: x.marketing, marketingConsentAt: x.marketing ? "2026-12-15T09:00:00.000Z" : null }, lockedFields: ["firstName", "lastName", "companyName", "fiscalCode", "email", "documents"] });
    }
    if (path === "/member/documenti" && req.method === "GET") return send(res, 200, { documents: A.documenti.filter((d) => d.chi === chi).map(({ chi: _c, ...d }) => d) });
    if (path === "/member/documenti" && req.method === "POST") {
      const r = caricaFile(url.searchParams.get("kind"));
      if (r.errore) return fail(res, ...r.errore);
      A.documenti.push({ ...r.doc, chi });
      return send(res, 201, r.doc);
    }
    // (1.0.264, §3sexies) Segnalazioni con foto.
    const emergenza = { number: "112", text: "In caso di feriti chiama il 112.", roadsidePhone: state.soccorso };
    const vistaSegnalazione = ({ chiave: _k, firma: _f, impronte, ...r }) => ({ ...r, photos: impronte.length });
    if (path === "/member/segnalazioni" && state.funzioni) {
      if (req.method === "GET") return send(res, 200, { enabled: state.funzioni.reports === true, emergency: emergenza, reports: [...state.segnalazioni].reverse().map(vistaSegnalazione) });
      if (state.siteTest) return soloLettura();
      if (!state.funzioni.reports) return fail(res, 503, "reports_unavailable", "Segnalazioni non attive");
      const b = body ?? {};
      const chiave = String(req.headers["idempotency-key"] ?? "");
      if (!["guasto", "incidente", "danno", "multa", "altro"].includes(b.type) || String(b.message ?? "").length < 5 || (["guasto", "incidente"].includes(b.type) && typeof b.vehicleDrivable !== "boolean") || (b.type === "incidente" && typeof b.injuries !== "boolean")) return fail(res, 422, "invalid_data", "Dati non validi");
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(chiave)) return fail(res, 422, "idempotency_key_required", "Idempotency-Key mancante");
      if (state.mismatch > 0) {
        state.mismatch--;
        return fail(res, 422, "idempotency_mismatch", "Stessa chiave con dati diversi");
      }
      const prima = state.segnalazioni.find((x) => x.chiave === chiave);
      if (prima) return prima.firma === JSON.stringify(b) ? send(res, 200, { report: vistaSegnalazione(prima), emergency: emergenza }) : fail(res, 422, "idempotency_mismatch", "Stessa chiave con dati diversi");
      if (!noleggiArea("it").some((n) => n.code === b.reservationCode)) return fail(res, 404, "not_found", "Noleggio non trovato");
      const r = { code: `RS-2026-${String(++state.contaRichieste).padStart(6, "0")}`, type: b.type, reservationCode: b.reservationCode, status: "ricevuta", urgent: b.vehicleDrivable === false || b.injuries === true, message: b.message, vehicleDrivable: b.vehicleDrivable ?? null, injuries: b.injuries ?? null, location: b.location ?? null, occurredAt: b.occurredAt ?? null, createdAt: new Date().toISOString(), impronte: [], chiave, firma: JSON.stringify(b) };
      state.segnalazioni.push(r);
      return send(res, 201, { report: vistaSegnalazione(r), emergency: emergenza });
    }
    const fotoDi = /^\/member\/segnalazioni\/([A-Z0-9-]+)\/foto$/.exec(path);
    if (fotoDi && state.funzioni && req.method === "POST") {
      if (!state.funzioni.reports) return fail(res, 503, "reports_unavailable", "Segnalazioni non attive");
      const r = state.segnalazioni.find((x) => x.code === fotoDi[1]);
      if (!r) return fail(res, 404, "not_found", "Segnalazione non trovata");
      if (!binario || !/^(ffd8ff|89504e47|25504446)/.test(grezzo.subarray(0, 4).toString("hex"))) return fail(res, 415, "invalid_file_type", "Formato non ammesso");
      if (state.fotoGiu > 0) {
        state.fotoGiu--;
        return fail(res, 503, "unavailable", "Servizio non disponibile");
      }
      const impronta = grezzo.toString("base64");
      if (!r.impronte.includes(impronta)) {
        if (r.impronte.length >= 8) return fail(res, 409, "too_many_photos", "Troppe foto");
        r.impronte.push(impronta);
      }
      return send(res, 201, { report: vistaSegnalazione(r) });
    }
    if (path === "/member/logout" && req.method === "POST") {
      state.sessioniArea.clear();
      A.sessioni.clear();
      return send(res, 200, { ok: true });
    }
  }
  function caricaFile(kind) {
    if (!TIPI_DOC.includes(kind)) return { errore: [422, "invalid_data", "Tipo di documento non valido"] };
    if (!binario || grezzo.length === 0) return { errore: [415, "invalid_file_type", "Manda il file come corpo della richiesta"] };
    if (grezzo.length > 10 * 1024 * 1024) return { errore: [413, "file_too_large", "File troppo grande"] };
    const magic = grezzo.subarray(0, 4).toString("hex");
    if (!(magic.startsWith("ffd8ff") || magic === "89504e47" || magic === "25504446")) return { errore: [415, "invalid_file_type", "Formato non ammesso"] };
    // (1.0.260) Codice proprio del limite del giorno (prima era lo stesso dei tentativi).
    if (state.caricati.length >= state.caricamentiMax) return { errore: [429, "too_many_uploads", "Troppi caricamenti oggi: riprova domani o porta i documenti al banco"] };
    const doc = { id: randomUUID(), kind, status: "da_verificare", uploadedAt: new Date().toISOString(), via: path.startsWith("/checkin") ? "checkin_online" : "area_cliente" };
    state.caricati.push({ kind, via: doc.via, byte: grezzo.length, tipo: req.headers["content-type"] });
    return { doc };
  }
  // (P11, 1.0.259) Check-in online della prenotazione del cliente di prova o di una prenotazione pagata qui.
  const ci = /^\/checkin\/([A-Z0-9-]+)(?:\/(conducenti)\/(\d)|\/(documenti|firma))?$/.exec(path);
  if (ci) {
    const t = req.method === "GET" || binario ? url.searchParams.get("t") : body?.t;
    if (state.siteTest || ci[1].startsWith("PROVA-")) return fail(res, 409, "site_test_checkin", "Il check-in online non si prova con la chiave dell'anteprima");
    const h = [...state.holds.values()].find((x) => x.code === ci[1]);
    const buono = ci[1] === CODICE_AREA ? t === GETTONE_AREA : h && t === GETTONE_GESTIONE;
    if (!buono) return fail(res, 404, "not_found", "Prenotazione non trovata");
    if (state.linkScaduto) return fail(res, 410, "link_expired", "Il link è scaduto");
    const b = h ? h.body : PRENOTAZIONE_AREA;
    if (!A.checkin.has(ci[1])) A.checkin.set(ci[1], { conducenti: [], documenti: [], firma: null });
    const c = A.checkin.get(ci[1]);
    const aperto = new Date(b.pickupAt) > new Date();
    const passi = () => {
      const dati = c.conducenti.some((d) => d.n === 1);
      return { dati, documenti: dati && c.conducenti.every((d) => TIPI_DOC.every((k) => c.documenti.some((x) => x.n === d.n && x.kind === k))), firma: Boolean(c.firma) };
    };
    const maschera = (v) => (v ? "•".repeat(Math.max(0, v.length - 3)) + v.slice(-3) : null);
    const vista = (altro = {}) => {
      const st = passi();
      const cat = categories.find((x) => x.id === b.categoryId);
      return { code: ci[1], status: "confermata", pickupAt: b.pickupAt, returnAt: b.returnAt, pickupBranchName: branches.find((x) => x.id === b.pickupBranchId)?.name ?? null, categoryCode: cat?.code ?? null, categoryName: cat?.name ?? null, open: aperto, closedReason: aperto ? null : "L'ora del ritiro è passata: completa il check-in al banco", ...(state.chiusoCodice ? { closedReasonCode: aperto ? null : state.chiusoCodice } : {}), maxDrivers: 4, steps: st, completed: st.dati && st.documenti && st.firma, verified: false, drivers: c.conducenti.map((d) => ({ n: d.n, firstName: d.firstName, lastName: d.lastName, birthDate: d.birthDate, licenseNumber: maschera(d.licenseNumber), licenseCountry: d.licenseCountry, licenseExpiresOn: d.licenseExpiresOn, idDocumentType: d.idDocumentType, idDocumentNumber: maschera(d.idDocumentNumber), idDocumentExpiresOn: d.idDocumentExpiresOn, saved: FACOLTATIVI.filter((k) => d[k]), documents: c.documenti.filter((x) => x.n === d.n).map(({ n: _n, ...x }) => x) })), terms: state.condizioni ? { code: "condizioni_breve", version: state.versioneCondizioni, title: "Condizioni generali di prova", status: "pubblicato", body: TESTI_LEGALI.condizioni, declarations: DICHIARAZIONI } : null, signature: c.firma, contractSignedAtDesk: true, ...altro };
    };
    if (!ci[2] && !ci[4] && req.method === "GET") return send(res, 200, vista());
    if (!aperto) return fail(res, 409, "checkin_closed", "Il check-in online è chiuso");
    if (ci[2] && req.method === "PUT") {
      const n = Number(ci[3]);
      const d = body ?? {};
      if (["firstName", "lastName", "birthDate", "licenseNumber", "licenseCountry", "licenseIssuedBy", "licenseExpiresOn", "idDocumentType", "idDocumentNumber", "idDocumentExpiresOn"].some((k) => !d[k])) return fail(res, 422, "invalid_data", "Dati non validi");
      const ritiro = b.pickupAt.slice(0, 10);
      const eta = Number(ritiro.slice(0, 4)) - Number(d.birthDate.slice(0, 4)) - (ritiro.slice(5) < d.birthDate.slice(5) ? 1 : 0);
      if (eta < rules.driverAgeMin) return fail(res, 422, "driver_troppo_giovane", "Conducente non ammesso: età");
      if (d.licenseExpiresOn < ritiro) return fail(res, 422, "driver_patente_scaduta", "Conducente non ammesso: patente già scaduta");
      if (d.idDocumentExpiresOn < ritiro) return fail(res, 422, "driver_documento_scaduto", "Conducente non ammesso: documento già scaduto");
      if (!state.prima269 && state.etaCategoria && eta < state.etaCategoria) return fail(res, 422, "driver_age_category", `Per questa categoria il conducente deve avere almeno ${state.etaCategoria} anni`);
      const { t: _t, ...dati } = d;
      // Stessa persona come nel vero: stessa patente e data di nascita, oppure stesso nome e una delle due.
      const uguale = (x, k) => String(x[k] ?? "").trim().toLowerCase() === String(dati[k] ?? "").trim().toLowerCase();
      const gemello = c.conducenti.find((x) => x.n !== n && [uguale(x, "licenseNumber"), uguale(x, "birthDate"), uguale(x, "firstName") && uguale(x, "lastName")].filter(Boolean).length >= 2);
      if (!state.prima269 && gemello) return send(res, 422, { error: "driver_duplicate", message: `Questa persona è già nel check-in come conducente ${gemello.n}`, details: { n: gemello.n } });
      // La stessa persona (patente e data di nascita) tiene i facoltativi già salvati se arrivano vuoti.
      const prima = c.conducenti.find((x) => x.n === n);
      if (prima && prima.licenseNumber === dati.licenseNumber && prima.birthDate === dati.birthDate) for (const k of FACOLTATIVI) if (!dati[k] && prima[k]) dati[k] = prima[k];
      // (1.0.260) Se qualcosa cambia davvero l'accettazione si annulla; se cambiano numero o scadenza di patente o
      // documento, le foto di quella parte non valgono più. Rimandare gli stessi dati non cambia niente.
      if (!prima || Object.keys(dati).some((k) => (dati[k] ?? null) !== (prima[k] ?? null) && (dati[k] || !FACOLTATIVI.includes(k)))) c.firma = null;
      for (const [parte, campi] of [["patente", ["licenseNumber", "licenseExpiresOn"]], ["documento", ["idDocumentNumber", "idDocumentExpiresOn"]]])
        if (prima && campi.some((k) => prima[k] !== dati[k])) c.documenti = c.documenti.filter((x) => x.n !== n || !x.kind.startsWith(parte));
      // Prima della 1.0.269 la stessa persona in due posti non era un errore: quello di prima si liberava senza dirlo.
      const altrove = c.conducenti.filter((x) => x.n !== n && x.licenseNumber === dati.licenseNumber && x.birthDate === dati.birthDate).map((x) => x.n);
      c.documenti = c.documenti.filter((x) => !altrove.includes(x.n));
      c.conducenti = [...c.conducenti.filter((x) => x.n !== n && !altrove.includes(x.n)), { ...dati, n }].sort((x, y) => x.n - y.n);
      const avvisi = d.licenseExpiresOn < b.returnAt.slice(0, 10) ? ["la patente scade prima della riconsegna"] : [];
      return send(res, 200, vista({ warnings: avvisi }));
    }
    if (ci[4] === "documenti" && req.method === "POST") {
      const n = Number(url.searchParams.get("n"));
      if (!c.conducenti.some((d) => d.n === n)) return fail(res, 422, "driver_missing", "Prima inserisci i dati del conducente");
      if (state.conducenteCambiato) {
        state.conducenteCambiato = false;
        c.conducenti = c.conducenti.map((d) => (d.n === n ? { ...d, firstName: "Altra", lastName: "Persona", licenseNumber: "PROVA54321" } : d));
        c.documenti = c.documenti.filter((x) => x.n !== n);
        c.firma = null;
        return fail(res, 409, "driver_changed", "Il conducente è appena cambiato: controlla i dati e ricarica la foto");
      }
      const r = caricaFile(url.searchParams.get("kind"));
      if (r.errore) return fail(res, ...r.errore);
      c.documenti.push({ ...r.doc, n });
      return send(res, 201, { ...r.doc, n });
    }
    if (ci[4] === "firma" && req.method === "POST") {
      const st = passi();
      if (!st.dati || !st.documenti) return fail(res, 409, "checkin_incomplete", "Completa prima dati e documenti");
      if (!state.condizioni) return fail(res, 409, "no_legal_text", "Condizioni non pubblicate");
      if (body?.termsVersion && body.termsVersion !== state.versioneCondizioni) return fail(res, 409, "terms_changed", "Le condizioni di noleggio sono cambiate: rileggile e accetta di nuovo");
      if (body?.accept !== true || String(body?.name ?? "").trim().length < 3 || DICHIARAZIONI.some((x) => x.required && body?.acceptances?.[x.key] !== true)) return fail(res, 422, "acceptance_required", "Manca un'accettazione");
      c.firma = { signedAt: new Date().toISOString(), name: body.name.trim(), termsVersion: `condizioni_breve@${state.versioneCondizioni}` };
      return send(res, 200, vista());
    }
  }

  if (path === "/config")
    return send(res, 200, { ...(state.eta ? { ageSurcharges: ETA_FINTA } : {}), branches: state.sedi ? branches.map((b) => ({ ...b, ...(state.sedi[b.code] ?? {}) })) : branches, categories, extras: state.prima269 ? extras.map(({ minChargeDays: _min, maxChargeDays: _max, ...x }) => x) : extras, protections: state.senzaProtezioni ? [] : state.franchigie271 ? protections.map((p) => ({ ...p, deductibleNote: p.deductibleNote && `Testo per il cliente (${url.searchParams.get("lang") ?? "it"})`, byCategory: p.byCategory.map((c) => ({ ...c, damageVehicleValue: false, theftVehicleValue: false })) })) : protections, oneWay: [], rules: { ...rules, ...(state.franchigie271 ? { protectionRequired: true } : {}), onlineBooking: { enabled: state.online, live: false, mode: "test" } }, turnstileSiteKey: state.turnstile, siteTest: state.siteTest, ...(state.funzioni ? { features: { reports: state.funzioni.reports === true, monthlyPrices: state.funzioni.monthlyPrices === true } } : {}), lang: url.searchParams.get("lang") ?? "it" });
  // (1.0.264, §3sexies) Canoni del mensile: importi inventati; la seconda categoria senza i dati facoltativi, OLB senza listino.
  if (path === "/mensile" && state.funzioni) {
    const sede = branches.find((x) => x.id === url.searchParams.get("branchId"));
    if (!sede) return fail(res, 422, "invalid_branch", "Sede non disponibile");
    const enabled = state.funzioni.monthlyPrices === true;
    const riga = (c, altro) => ({ categoryId: c.id, code: c.code, name: c.name, exampleModels: c.exampleModels, isCommercial: c.isCommercial, minDays: 30, maxDays: null, ...altro });
    return send(res, 200, { enabled, branchId: sede.id, startDate: url.searchParams.get("startDate"), categories: enabled && sede.code === "CAG" ? [
      riga(categories[0], { kmIncludedPerMonth: 2000, extraKmCents: 15, prices: [{ minDays: 30, maxDays: 89, monthlyPriceCents: 61000 }, { minDays: 90, maxDays: null, monthlyPriceCents: 54900 }] }),
      riga(categories[1], { kmIncludedPerMonth: null, extraKmCents: null, prices: [{ minDays: 30, maxDays: null, monthlyPriceCents: 72000 }] }),
    ] : [] });
  }
  if (["/search", "/quote", "/bookings"].includes(path) && req.method === "POST") {
    const prob = problemaViaggio(body ?? {});
    if (prob) return fail(res, ...prob);
  }
  if (path === "/search")
    return send(res, 200, { results: categoriesFull.map((c) => (c.id === NON_DISPONIBILE || state.motivoTutte ? { categoryId: c.id, code: c.code, available: false, reason: state.motivo, ...(state.motivoCodice ? { reasonCode: state.motivoCodice[0], reasonValue: state.motivoCodice[1] ?? null, ...(state.motivoCodice[2] ? { reasonLeg: state.motivoCodice[2] } : {}) } : {}), quote: null, depositCents: c.depositCents } : { categoryId: c.id, code: c.code, available: true, reason: null, quote: quoteFor({ ...body, categoryId: c.id }), depositCents: c.depositCents })) });
  if ((path === "/quote" || path === "/bookings") && body?.couponCode && body.couponCode.toUpperCase() !== "PROVA10") return fail(res, 422, "invalid_coupon", `Coupon ${body.couponCode} non valido o scaduto`);
  if (path === "/bookings" && state.franchigie271 && !body?.insurancePackageId) return fail(res, 422, "protection_required", "Per prenotare online scegli una protezione");
  // Nel vero solo la prenotazione risponde 409: il preventivo di un'auto esaurita ha il prezzo e `available: false`.
  if (path === "/bookings" && body?.categoryId === NON_DISPONIBILE) return fail(res, 409, "not_available", "Nessun veicolo disponibile");
  // (gestionale 1.0.285) {"pagaOra": 5} con /__prova/config = sconto «Paga ora» acceso al 5% sul solo noleggio.
  if (path === "/quote" && state.pagaOra) {
    const q = quoteFor(body);
    const noleggio = q.lines.filter((l) => l.kind === "noleggio").reduce((x, l) => x + l.totalCents, 0);
    const sconto = Math.round((noleggio * state.pagaOra) / 100);
    const ora = body.payMode === "ora";
    const acconto = Math.round((q.totalCents * rules.advancePct) / 100);
    const scontato = { ...q, lines: [...q.lines, { kind: "sconto", code: "sconto_paga_ora", label: `Paga ora (${state.pagaOra} %)`, quantity: 1, unitCents: -sconto, totalCents: -sconto }], totalCents: q.totalCents - sconto };
    return send(res, 200, {
      available: body.categoryId !== NON_DISPONIBILE && !occupata(body.categoryId),
      quote: ora ? scontato : q,
      payNow: ora ? { amountCents: scontato.totalCents, full: true } : { amountCents: acconto, full: false },
      payAtPickupCents: ora ? 0 : q.totalCents - acconto,
      depositCents: deposito(body),
      payMode: ora ? "ora" : "acconto",
      payModes: { acconto: { totalCents: q.totalCents, payNowCents: acconto, payAtPickupCents: q.totalCents - acconto }, ora: { discountPct: state.pagaOra, totalCents: scontato.totalCents, discountCents: sconto, applied: true } },
    });
  }
  if (path === "/quote") {
    const q = quoteFor(body);
    const pay = Math.round((q.totalCents * rules.advancePct) / 100);
    return send(res, 200, { available: body.categoryId !== NON_DISPONIBILE && !occupata(body.categoryId), quote: q, payNow: { amountCents: pay, full: false }, payAtPickupCents: q.totalCents - pay, depositCents: deposito(body) });
  }
  if (path === "/bookings" && req.method === "POST") {
    const key = String(req.headers["idempotency-key"] ?? "");
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return fail(res, 422, "idempotency_key_required", "Intestazione Idempotency-Key mancante o non valida");
    if (!state.online && !state.siteTest) return fail(res, 503, "online_bookings_off", "Prenotazione online non ancora attiva: chiamaci o scrivici");
    if (body.acceptTerms !== true || body.acceptPrivacy !== true) return fail(res, 422, "invalid", "Servono le due accettazioni");
    if (state.turnstile && body.turnstileToken !== GETTONE_PROVA_TURNSTILE) return fail(res, 400, "turnstile_failed", "Verifica anti-robot non riuscita");
    if (state.idempotency.has(key)) return send(res, 201, state.idempotency.get(key));
    if (occupata(body.categoryId)) return fail(res, 409, "not_available", "Nessun veicolo disponibile");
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
    // Come il vero: chiude prima la pagina di Stripe; se non è sicuro risponde 409, un blocco già chiuso non si richiude.
    if (h.status === "attivo" && state.chiusuraIncerta) return fail(res, 409, "payment_in_progress", "Pagamento in verifica: riprova tra un minuto");
    if (h.status !== "attivo") return fail(res, 409, "hold_not_active", "Questo blocco non è più attivo");
    h.status = "annullato";
    return send(res, 200, { hold: holdView(h) });
  }
  // «La mia prenotazione» dal link di gestione (forma di GET /bookings/:code del gestionale).
  const manage = /^\/bookings\/([A-Za-z0-9-]+)(\/cancel|\/modifica(?:\/preventivo)?)?$/.exec(path);
  if (manage && state.linkScaduto) return fail(res, 410, "link_expired", "Il link è scaduto: chiedine uno nuovo dalla pagina «Gestisci prenotazione»");
  if (manage) {
    const area = manage[1] === CODICE_AREA ? { code: CODICE_AREA, body: PRENOTAZIONE_AREA, totalCents: 24000, payNowCents: 24000, siteTest: false } : null;
    const h = area ?? [...state.holds.values()].find((x) => x.code === manage[1]);
    const t = req.method === "GET" ? url.searchParams.get("t") : body?.t;
    if (!h || t !== (area ? GETTONE_AREA : GETTONE_GESTIONE)) return fail(res, 404, "not_found", "Prenotazione non trovata");
    const b = h.body;
    const sede = (id) => {
      const s = branches.find((x) => x.id === id) ?? branches[0];
      return { id: s.id, code: s.code, name: s.name, address: s.address, phone: s.phone };
    };
    const c = categories.find((x) => x.id === b.categoryId) ?? categories[0];
    const q = quoteFor(b);
    // (1.0.270) Un altro invio sta già annullando: si finisce dopo qualche lettura.
    if (state.annulloInCorso > 0 && manage[2] === "/cancel" && state.inAnnullo.add(h.code)) return fail(res, 409, "cancel_in_progress", "L'annullamento è già in corso: ricarica la pagina tra un minuto");
    if (state.annulloInCorso > 0 && req.method === "GET" && state.inAnnullo.has(h.code) && --state.annulloInCorso === 0) state.annullate.add(h.code);
    if (state.annullate.has(h.code)) h.annullata = true;
    // (1.0.269) Annullo rifiutato con il motivo. L'ora del ritiro passata vale anche senza configurarlo.
    const noAnnullo = h.annullata ? "stato" : state.prima269 ? null : (state.annulloBlocco ?? (new Date(b.pickupAt) <= new Date() ? "iniziata" : null));
    if (manage[2] === "/cancel" && req.method === "POST") {
      if (noAnnullo && !state.prima269) return send(res, 409, { error: "not_cancellable", message: "Frase di prova del gestionale", details: { reason: noAnnullo } });
      h.annullata = true;
    }
    // (1.0.264, §3sexies) Cambio date: solo una richiesta, la prenotazione resta com'è.
    const richiesta = state.cambi.get(h.code);
    const blocco = h.siteTest ? "site_test" : h.annullata ? "stato" : richiesta ? "richiesta_aperta" : (state.cambioBlocco ?? null);
    if (manage[2]?.startsWith("/modifica")) {
      if (!state.funzioni) return fail(res, 404, "not_found", "Risorsa inesistente");
      const chiave = String(req.headers["idempotency-key"] ?? "");
      const invia = manage[2] === "/modifica";
      const ripetuta = invia && richiesta?.chiave === chiave;
      if (!ripetuta) {
        if (blocco === "site_test") return fail(res, 409, "site_test_change", "Prenotazione di prova");
        if (blocco && (invia || blocco !== "richiesta_aperta")) return fail(res, 409, "change_not_possible", "Cambio date non possibile");
        const prob = problemaViaggio({ ...b, pickupAt: body.pickupAt, returnAt: body.returnAt });
        if (prob) return fail(res, ...prob);
        if (+new Date(body.pickupAt) === +new Date(b.pickupAt) && +new Date(body.returnAt) === +new Date(b.returnAt)) return fail(res, 422, "no_change", "Le date sono uguali a quelle di adesso");
      }
      const nuova = state.cambioProblema ? null : quoteFor({ ...b, pickupAt: body.pickupAt, returnAt: body.returnAt });
      const esito = { available: !state.cambioPieno, currentTotalCents: h.totalCents, quote: nuova, differenceCents: nuova ? nuova.totalCents - h.totalCents : null, problem: state.cambioProblema ? { code: state.cambioProblema, message: "Il prezzo lo conferma la sede" } : null, indicative: true };
      if (!invia) return send(res, 200, esito);
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(chiave)) return fail(res, 422, "idempotency_key_required", "Idempotency-Key mancante");
      if (state.mismatch > 0) {
        state.mismatch--;
        return fail(res, 422, "idempotency_mismatch", "Stessa chiave con dati diversi");
      }
      const r = ripetuta ? richiesta : { code: `RS-2026-${String(++state.contaRichieste).padStart(6, "0")}`, status: "ricevuta", pickupAt: body.pickupAt, returnAt: body.returnAt, createdAt: new Date().toISOString(), chiave, message: body.message ?? null };
      state.cambi.set(h.code, r);
      return send(res, ripetuta ? 200 : 201, { ok: true, code: r.code, request: r, ...esito });
    }
    const view = {
      code: h.code, state: h.annullata ? "annullata" : "confermata", status: h.annullata ? "annullata" : "confermata",
      customer: { firstName: b.customer?.firstName ?? null, lastName: b.customer?.lastName ?? null, email: b.customer?.email ?? null },
      category: { code: state.categoriaNuova ? "NUOVA_PROVA" : c.code, name: c.name, exampleModels: c.exampleModels },
      pickup: { at: b.pickupAt, branch: sede(b.pickupBranchId), afterHours: false },
      return: { at: b.returnAt, branch: sede(b.returnBranchId), afterHours: false },
      protection: null, lines: state.righeConCodice ? q.lines : q.lines.map(({ code: _code, ...l }) => l),
      totalCents: h.totalCents, paidCents: h.annullata ? 0 : h.payNowCents, payAtPickupCents: h.annullata ? 0 : h.totalCents - h.payNowCents, depositCents: deposito(b),
      payment: null, paymentDueBy: null,
      cancellation: h.annullata || noAnnullo ? { possible: false, free: false, penaltyCents: 0, refundCents: 0, noticeHours: null, ...(state.prima269 ? {} : { reason: noAnnullo ?? "stato", message: "Frase di prova del gestionale" }) } : { possible: true, free: true, penaltyCents: 0, refundCents: h.payNowCents, noticeHours: rules.cancellationNoticeHours, ...(state.prima269 ? {} : { reason: null, message: null }) }, cancelReason: h.annullata ? "Annullata dal cliente" : null,
      siteTest: h.siteTest,
      ...(state.funzioni ? { change: { possible: !blocco, reason: blocco, message: blocco ? "Frase di prova del gestionale" : null, request: richiesta ? { code: richiesta.code, status: richiesta.status, pickupAt: richiesta.pickupAt, returnAt: richiesta.returnAt, createdAt: richiesta.createdAt } : null } } : {}),
    };
    if (manage[2]) return send(res, 200, { penaltyCents: 0, refundedCents: h.payNowCents, notRefundedCents: 0, booking: view });
    return send(res, 200, view);
  }
  return fail(res, 404, "not_found", "Risorsa inesistente");
}).listen(PORT, () => console.log(`Gestionale finto pronto sulla porta ${PORT}`));
