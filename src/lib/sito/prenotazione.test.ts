import { describe, expect, it } from "vitest";

import { romeToIso } from "@/lib/sito/fuso";
import type { WBranch, WConfig } from "@/lib/werent-booking.functions";

import {
  acquistoDaContare,
  aggiungiGiorni,
  chiaveErrore,
  chiusaQuelGiorno,
  controllaRicerca,
  mostraAnnulloGratis,
  hrefWhatsappSede,
  scelteDiPagamento,
  totaleExtraDaRighe,
  etaPerIndirizzo,
  fasceEta,
  fasciaScelta,
  prezzoAlGiorno,
  orariDivisi,
  dopoIlRitorno,
  dopoLaChiusura,
  eCodiceProva,
  extraDaTesto,
  extraInTesto,
  fotoCategoria,
  giornoSettimana,
  inStagione,
  leggiRicerca,
  motivoNonDisponibile,
  numeroWhatsapp,
  orariDelGiorno,
  perTipo,
  problemaEta,
  slugSede,
  viaggioDa,
} from "./prenotazione";

const sede = (x: Partial<WBranch>): WBranch => ({
  id: "11111111-1111-4111-8111-111111111111",
  code: "CAG",
  name: "Sede di prova",
  city: "Città",
  address: "Via di prova",
  phone: null,
  isAirport: true,
  afterHoursAvailable: false,
  afterHoursFeeCents: null,
  seasonStart: null,
  seasonEnd: null,
  ...x,
});
const config = (branches: WBranch[], minLeadHours = 2): WConfig => ({
  branches,
  categories: [],
  extras: [],
  protections: [],
  oneWay: [],
  rules: {
    driverAgeMin: 19,
    driverAgeMax: 86,
    minLeadHours,
    holdMinutes: 15,
    advancePct: 20,
    fullPaymentWithinDays: 7,
    cancellationNoticeHours: 48,
    cancellationMinPenaltyCents: 8000,
  },
});

describe("stato della ricerca nell'indirizzo", () => {
  it("(18/12/2026, A4) pagina di arrivo di un annuncio: `da` o il vecchio parametro della sede, e i parametri degli annunci non disturbano", async () => {
    const { ricercaDaIndirizzo } = await import("./prenotazione");
    expect(ricercaDaIndirizzo("?da=LIN&gclid=TEST&utm_source=google")).toEqual({ da: "LIN" });
    expect(ricercaDaIndirizzo("?" + ["from", "CAG"].join("=") + "&class=business&gclid=TEST")).toEqual({ da: "CAG" });
    expect(ricercaDaIndirizzo("?da=LIN&" + ["from", "CAG"].join("="))).toEqual({ da: "LIN" });
    expect(ricercaDaIndirizzo("?date_from=2027-03-01&time_from=09:30&date_to=2027-03-04")).toEqual({ dal: "2027-03-01", oraDal: "09:30", al: "2027-03-04" });
    expect(ricercaDaIndirizzo("?da=%3Cscript%3E&dal=ieri")).toEqual({});
    expect(ricercaDaIndirizzo("")).toEqual({});
  });

  it("tiene solo i campi validi", () => {
    expect(
      leggiRicerca({ da: "CAG", dal: "2027-03-01", oraDal: "10:00", al: "x", tipo: "barca", cat: "non-uuid" }),
    ).toEqual({ da: "CAG", dal: "2027-03-01", oraDal: "10:00" });
  });
  it("extra in testo e ritorno", () => {
    const id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    expect(extraInTesto([{ extraId: id, quantity: 2 }, { extraId: id, quantity: 0 }])).toBe(`${id}:2`);
    expect(extraDaTesto(`${id}:2`)).toEqual([{ extraId: id, quantity: 2 }]);
    expect(extraInTesto([])).toBeUndefined();
  });
  it("viaggio solo con sedi del gestionale e date", () => {
    const c = config([sede({}), sede({ id: "22222222-2222-4222-8222-222222222222", code: "OLB" })]);
    expect(viaggioDa({ da: "XXX", dal: "2027-03-01", al: "2027-03-04" }, c)).toBeNull();
    const v = viaggioDa({ da: "cag", a: "OLB", dal: "2027-03-01", al: "2027-03-04" }, c)!;
    expect(v.trip.returnBranchId).toBe("22222222-2222-4222-8222-222222222222");
    expect(v.trip.timeFrom).toBe("10:00");
  });
});

describe("orari e stagione dalle sedi del gestionale", () => {
  it("giorno della settimana come nel gestionale (1 = lunedì)", () => {
    expect(giornoSettimana("2027-03-01")).toBe(1);
    expect(giornoSettimana("2027-03-07")).toBe(7);
    expect(aggiungiGiorni("2027-02-27", 3)).toBe("2027-03-02");
  });
  it("fasce che passano la mezzanotte valgono anche il giorno dopo", () => {
    const orari = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAt: "07:00", closesAt: "01:30" }));
    const o = orariDelGiorno({ afterHoursAvailable: false, orari }, "2027-03-02");
    expect(o).toContain("00:15");
    expect(o).toContain("01:30");
    expect(o).not.toContain("01:45");
    expect(o).not.toContain("06:45");
    expect(o).toContain("07:00");
    expect(o).toContain("23:45");
  });
  it("giorno chiuso, orario speciale, fuori orario", () => {
    const orari = [{ weekday: 1, opensAt: "09:00", closesAt: "18:00" }];
    expect(orariDelGiorno({ afterHoursAvailable: false, orari, closedDays: ["2027-03-01"] }, "2027-03-01")).toEqual([]);
    expect(
      orariDelGiorno(
        { afterHoursAvailable: false, orari, specialDays: [{ day: "2027-03-01", opensAt: "10:00", closesAt: "11:00" }] },
        "2027-03-01",
      ),
    ).toEqual(["10:00", "10:15", "10:30", "10:45", "11:00"]);
    expect(orariDelGiorno({ afterHoursAvailable: true, orari }, "2027-03-01")).toHaveLength(96);
    expect(orariDelGiorno({ afterHoursAvailable: false }, "2027-03-01")).toHaveLength(96);
  });
  it("stagione dal gestionale, anche a cavallo d'anno", () => {
    const olb = { seasonStart: "06-01", seasonEnd: "08-30" };
    expect(inStagione(olb, "2027-06-01")).toBe(true);
    expect(inStagione(olb, "2027-08-31")).toBe(false);
    expect(inStagione({ seasonStart: "11-01", seasonEnd: "02-28" }, "2027-01-10")).toBe(true);
    expect(inStagione({ seasonStart: null, seasonEnd: null }, "2027-01-10")).toBe(true);
  });
});

describe("controlli della ricerca con le regole di /config", () => {
  const adesso = Date.parse("2027-03-01T08:00:00Z");
  it("preavviso letto dal gestionale, non scritto nel sito", () => {
    const c = config([sede({})], 5);
    const p = controllaRicerca({ da: "CAG", dal: "2027-03-01", oraDal: "12:00", al: "2027-03-03" }, c, adesso, romeToIso);
    expect(p).toEqual({ codice: "preavviso", ore: 5 });
    expect(
      controllaRicerca({ da: "CAG", dal: "2027-03-01", oraDal: "12:00", al: "2027-03-03" }, config([sede({})], 1), adesso, romeToIso),
    ).toBeNull();
  });
  it("riconsegna prima del ritiro, sede sconosciuta, stagione", () => {
    const c = config([sede({}), sede({ code: "OLB", seasonStart: "06-01", seasonEnd: "08-30" })]);
    expect(controllaRicerca({ da: "CAG", dal: "2027-03-05", al: "2027-03-04" }, c, adesso, romeToIso)).toEqual({ codice: "ordine" });
    expect(controllaRicerca({ da: "ZZZ", dal: "2027-03-05", al: "2027-03-06" }, c, adesso, romeToIso)).toEqual({ codice: "sede" });
    expect(controllaRicerca({ da: "OLB", dal: "2027-03-05", al: "2027-03-06" }, c, adesso, romeToIso)?.codice).toBe("stagione");
  });
  it("n. 9: sede chiusa quel giorno = la ricerca si ferma con il motivo, come nel gestionale", () => {
    const chiusa = sede({ code: "OLB", closedDays: ["2027-03-08"] });
    const c = config([sede({}), chiusa]);
    // Ritiro in un giorno di chiusura: il gestionale lo rifiuta, anche con il fuori orario.
    expect(controllaRicerca({ da: "OLB", dal: "2027-03-08", al: "2027-03-10" }, c, adesso, romeToIso)).toEqual({ codice: "chiusa", parte: "pickup" });
    const fuori = config([sede({ code: "OLB", closedDays: ["2027-03-08"], afterHoursAvailable: true })]);
    expect(controllaRicerca({ da: "OLB", dal: "2027-03-08", al: "2027-03-10" }, fuori, adesso, romeToIso)).toEqual({ codice: "chiusa", parte: "pickup" });
    // Riconsegna in un giorno di chiusura: il gestionale la accetta (solo un avviso all'ufficio), quindi passa.
    expect(controllaRicerca({ da: "CAG", a: "OLB", dal: "2027-03-05", al: "2027-03-08" }, c, adesso, romeToIso)).toBeNull();
    expect(controllaRicerca({ da: "OLB", dal: "2027-03-07", al: "2027-03-09" }, c, adesso, romeToIso)).toBeNull();
    // Giorno della settimana senza orari e senza fuori orario: rifiutati ritiro e riconsegna. 2027-03-07 è domenica.
    const feriale = [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensAt: "08:00", closesAt: "20:00" }));
    const soloFeriale = config([sede({ pickupHours: feriale, returnHours: feriale })]);
    expect(controllaRicerca({ da: "CAG", dal: "2027-03-07", al: "2027-03-09" }, soloFeriale, adesso, romeToIso)).toEqual({ codice: "chiusa", parte: "pickup" });
    expect(controllaRicerca({ da: "CAG", dal: "2027-03-05", al: "2027-03-07" }, soloFeriale, adesso, romeToIso)).toEqual({ codice: "chiusa", parte: "return" });
    expect(chiusaQuelGiorno(chiusa, "2027-03-08", "return")).toBe(false);
  });
  it("n. 10: con il fuori orario le ore si dividono in apertura e fuori orario", () => {
    const ore = [{ weekday: 5, opensAt: "08:00", closesAt: "20:00" }];
    const g = orariDivisi(sede({ afterHoursAvailable: true, pickupHours: ore, returnHours: ore }), "2027-03-05", "pickup")!;
    expect(g.normali[0]).toBe("08:00");
    expect(g.normali.at(-1)).toBe("20:00");
    expect(g.fuori).toContain("07:45");
    expect(g.fuori).toContain("20:15");
    expect(g.normali.length + g.fuori.length).toBe(96);
    // Senza fuori orario, o senza orari scritti: un elenco solo, come prima.
    expect(orariDivisi(sede({ pickupHours: ore }), "2027-03-05", "pickup")).toBeNull();
    expect(orariDivisi(sede({ afterHoursAvailable: true }), "2027-03-05", "pickup")).toBeNull();
    // B1: riconsegna in un giorno di chiusura, nessun supplemento nel gestionale = elenco unico senza etichetta.
    const chiusa = sede({ afterHoursAvailable: true, pickupHours: ore, returnHours: ore, closedDays: ["2027-03-05"] });
    expect(orariDivisi(chiusa, "2027-03-05", "return")).toBeNull();
  });
  it("n. 24: indirizzo senza date = «scegli le date», non «scegli dove ritiri»", () => {
    const c = config([sede({})]);
    expect(controllaRicerca({ da: "CAG" }, c, adesso, romeToIso)).toEqual({ codice: "date" });
    expect(controllaRicerca({ dal: "2027-03-05", al: "2027-03-06" }, c, adesso, romeToIso)).toEqual({ codice: "sede" });
  });
  it("n. 11: noleggio in giornata ammesso se l'ora di riconsegna è dopo quella di ritiro", () => {
    const c = config([sede({})]);
    const r = { da: "CAG", dal: "2027-03-05", oraDal: "09:00", al: "2027-03-05" };
    expect(controllaRicerca({ ...r, oraAl: "18:00" }, c, adesso, romeToIso)).toBeNull();
    expect(controllaRicerca({ ...r, oraAl: "09:00" }, c, adesso, romeToIso)).toEqual({ codice: "ordine" });
    expect(controllaRicerca({ ...r, oraAl: "08:45" }, c, adesso, romeToIso)).toEqual({ codice: "ordine" });
  });
  it("n. 2: «riconsegna in un'altra sede» spuntata senza sede = la ricerca si ferma", () => {
    const c = config([sede({}), sede({ code: "OLB" })]);
    const r = { da: "CAG", dal: "2027-03-05", al: "2027-03-08" };
    expect(controllaRicerca(r, c, adesso, romeToIso, true)).toEqual({ codice: "sede_riconsegna" });
    expect(controllaRicerca({ ...r, a: "OLB" }, c, adesso, romeToIso, true)).toBeNull();
    // Casella non spuntata: riconsegna nella sede di ritiro, come prima.
    expect(controllaRicerca(r, c, adesso, romeToIso)).toBeNull();
    // Prima si chiede la sede di ritiro.
    expect(controllaRicerca({ ...r, da: undefined }, c, adesso, romeToIso, true)).toEqual({ codice: "sede" });
  });
});

describe("categorie, errori, sedi", () => {
  it("foto per codice di categoria, con ripiego", () => {
    expect(fotoCategoria({ code: "ECONOMY", isCommercial: false })).toBe("mese-panda");
    expect(fotoCategoria({ code: "NUOVA", isCommercial: true })).toBe("mese-ducato");
    expect(fotoCategoria({ code: "NUOVA", isCommercial: false })).toBe("mese-c3");
    expect(perTipo([{ isCommercial: true }, { isCommercial: false }], "furgone")).toHaveLength(1);
  });
  it("codici d'errore con testo proprio e generico", () => {
    expect(chiaveErrore("too_soon")).toBe("sito.errori.too_soon");
    expect(chiaveErrore("sandbox_live_payments")).toBe("sito.errori.sandbox_live_payments");
    expect(chiaveErrore("boh")).toBe("sito.errori.generico");
    expect(eCodiceProva("PROVA-AB12CD34EF")).toBe(true);
    expect(eCodiceProva("WR-123")).toBe(false);
  });
  it("auto non disponibile: frasi vere di /search, mai «esaurita» se il motivo è un altro", () => {
    const m = (reason: string | null, reasonCode?: string) => motivoNonDisponibile({ reason, ...(reasonCode ? { reasonCode } : {}) }, 21);
    expect(m("Esaurita per queste date")).toEqual({ chiave: "sito.errori.not_available" });
    expect(m("Età minima 23 anni")).toEqual({ chiave: "sito.motivo.eta_minima", valori: { n: 23 } });
    expect(m("Durata minima 3 giorni in questo periodo")).toEqual({ chiave: "sito.motivo.durata_minima", valori: { n: 3 } });
    expect(m("Non prenotabile online per queste date: contattaci")).toEqual({ chiave: "sito.errori.price_unavailable" });
    expect(m("Riconsegna a Olbia non consentita per ritiri a Elmas")).toEqual({ chiave: "sito.motivo.non_disponibile" });
    expect(m(null)).toEqual({ chiave: "sito.motivo.non_disponibile" });
  });
  it("auto non disponibile: codici della 1.0.267, con un testo in tutte le 9 lingue", async () => {
    const m = (reasonCode: string, reasonValue: number | null = null, reason = "Testo nuovo") => motivoNonDisponibile({ reason, reasonCode, reasonValue }, 21);
    expect(m("driver_age_category", 23)).toEqual({ chiave: "sito.motivo.eta_minima", valori: { n: 23 } });
    expect(m("driver_age_category")).toEqual({ chiave: "sito.motivo.eta_minima", valori: { n: 21 } });
    expect(m("min_duration", 3)).toEqual({ chiave: "sito.motivo.durata_minima", valori: { n: 3 } });
    expect(m("min_duration")).toEqual({ chiave: "sito.motivo.non_disponibile" });
    // Il codice vale più della frase; uno sconosciuto vuol dire «contattaci» (API-SITO).
    expect(m("not_available", null, "Età minima 23 anni")).toEqual({ chiave: "sito.errori.not_available" });
    expect(m("codice_mai_visto")).toEqual({ chiave: "sito.errori.price_unavailable" });
    const codici = ["not_available", "price_unavailable", "branch_closed_season", "branch_closed_day", "after_hours_not_available", "after_hours_slot", "one_way_not_allowed"];
    for (const c of codici) {
      expect(m(c)).toEqual({ chiave: `sito.errori.${c}` });
      expect(chiaveErrore(c)).toBe(`sito.errori.${c}`);
    }
    for (const l of ["it", "en", "de", "es", "fr", "pt", "ru", "ar", "zh"]) {
      const d = (await import(`../../i18n/sito/${l}.json`)).default as Record<string, string>;
      for (const k of [...codici.map((c) => `sito.errori.${c}`), "sito.errori.driver_age_category", "sito.motivo.non_disponibile"]) expect(d[k], `${l} ${k}`).toBeTruthy();
      for (const k of ["sito.motivo.eta_minima", "sito.motivo.durata_minima"]) expect(d[k], `${l} ${k}`).toContain("{n}");
    }
  });
  it("indirizzo della sede e numero WhatsApp", () => {
    expect(slugSede("Cagliari Elmas Aeroporto")).toBe("cagliari-elmas-aeroporto");
    expect(slugSede("Olbia «Costa» Smeralda!")).toBe("olbia-costa-smeralda");
    expect(numeroWhatsapp("+39 389 000 0000")).toBe("393890000000");
    expect(numeroWhatsapp("389 000 0000")).toBe("393890000000");
    expect(numeroWhatsapp("12")).toBeNull();
  });
});

describe("ritorno dalla pagina di pagamento", () => {
  const ora = Date.parse("2026-12-16T10:00:00Z");
  const tra = (min: number) => new Date(ora + min * 60_000).toISOString();
  const che = (state: string | null, min: number) => dopoIlRitorno(state ? { state, expiresAt: tra(min) } : null, tra(min), ora);
  it("stessa chiave solo finché il blocco vale; nuova dopo scadenza o annullo; mai due prenotazioni se ha già pagato", () => {
    expect(che("in_attesa_pagamento", 20)).toBe("stessa");
    expect(che("in_attesa_pagamento", 0)).toBe("chiudi");
    for (const s of ["non_riuscita", "rimborsata"]) expect(che(s, 20)).toBe("nuova");
    expect(che("confermata", -5)).toBe("esito");
    // Scaduto da poco e non ancora chiuso: potrebbe aver pagato, lo dice solo la chiusura del gestionale.
    expect(che("in_verifica", -5)).toBe("chiudi");
    expect([che(null, 20), che(null, -1)]).toEqual(["stessa", "chiudi"]);
    for (const s of ["non_riuscita", "rimborsata"]) expect(dopoLaChiusura(s)).toBe("nuova");
    for (const s of ["confermata", "in_verifica", "in_attesa_pagamento", null, undefined]) expect(dopoLaChiusura(s)).toBe("esito");
  });
});

describe("età del conducente (decisione del responsabile del 16/12/2026)", () => {
  const regole = { driverAgeMin: 19, driverAgeMax: 86 };
  const p = (nascita: string) => problemaEta(nascita, "2027-03-10", "2027-03-15", regole);
  it.each([
    ["2008-03-10", null, "19 anni il giorno del ritiro"],
    ["2008-03-11", "fuori", "19 anni il giorno dopo il ritiro"],
    ["1941-03-10", null, "86 anni il giorno del ritiro"],
    ["1941-03-12", null, "86 anni durante il noleggio"],
    ["1940-03-16", null, "87 anni il giorno dopo la riconsegna"],
    ["1940-03-15", "riconsegna", "87 anni il giorno della riconsegna"],
    ["1940-03-11", "riconsegna", "87 anni durante il noleggio"],
    ["1940-03-10", "fuori", "87 anni il giorno del ritiro"],
  ])("nato il %s: %s (%s)", (nascita, atteso, _caso) => expect(p(nascita)).toBe(atteso));
});

describe("acquisto da contare all'esito (GA4 e Google Ads)", () => {
  const h = (state: string, x: object = {}) => ({ state, totalCents: 24550, booking: { code: "WR-2026-000123" }, ...x });
  it("solo pagata e confermata, con codice, importo e valuta", () => {
    expect(acquistoDaContare(h("confermata"))).toEqual({ reservationCode: "WR-2026-000123", value: 245.5, currency: "EUR" });
  });
  it.each(["in_attesa_pagamento", "in_verifica", "non_riuscita", "rimborsata"])("%s: niente", (stato) => {
    expect(acquistoDaContare(h(stato))).toBeNull();
  });
  it("senza codice, di prova, a zero o senza dati: niente", () => {
    expect(acquistoDaContare(h("confermata", { booking: null }))).toBeNull();
    expect(acquistoDaContare(h("confermata", { siteTest: true }))).toBeNull();
    expect(acquistoDaContare(h("confermata", { booking: { code: "PROVA-123456" } }))).toBeNull();
    expect(acquistoDaContare(h("confermata", { totalCents: 0 }))).toBeNull();
    expect(acquistoDaContare(null)).toBeNull();
  });
});

describe("scheda dell'auto come il modello (18/12/2026)", () => {
  it("prezzo al giorno: media del totale, al centesimo in su, mai per un giorno solo", () => {
    expect(prezzoAlGiorno(10000, 3)).toBe(3334);
    expect(prezzoAlGiorno(9000, 3)).toBe(3000);
    expect(prezzoAlGiorno(9000, 1)).toBeNull();
    expect(prezzoAlGiorno(0, 3)).toBeNull();
    expect(prezzoAlGiorno(9000, 0)).toBeNull();
    expect(prezzoAlGiorno(Number.NaN, 3)).toBeNull();
    // Mai meno del vero: la cifra per i giorni copre sempre il totale.
    for (const [tot, g] of [[10001, 7], [33333, 4], [1, 2]] as const) expect(prezzoAlGiorno(tot, g)! * g).toBeGreaterThanOrEqual(tot);
  });

  it("cancellazione gratuita: solo con le ore del gestionale e se il termine non è già passato", () => {
    expect(mostraAnnulloGratis(48, false)).toBe(true);
    expect(mostraAnnulloGratis(48, true)).toBe(false);
    expect(mostraAnnulloGratis(0, false)).toBe(false);
    expect(mostraAnnulloGratis(Number.NaN, false)).toBe(false);
  });
});

describe("scelta fra «paga tutto ora» e acconto (gestionale 1.0.285)", () => {
  const acconto = { totalCents: 22000, payNowCents: 4400, payAtPickupCents: 17600 };
  const ora = { discountPct: 5, totalCents: 21200, discountCents: 800, applied: true };
  it("si mostra solo quando le due cifre sono davvero diverse e l'acconto è possibile", () => {
    expect(scelteDiPagamento({ payModes: { acconto, ora } })).toEqual({ acconto, ora });
    // Gestionale più vecchio o sconto spento: nessun campo.
    expect(scelteDiPagamento({})).toBeNull();
    expect(scelteDiPagamento(undefined)).toBeNull();
    // Ritiro vicino: si paga comunque tutto, lo sconto è già nel prezzo.
    expect(scelteDiPagamento({ payModes: { ora } })).toBeNull();
    // Un altro sconto è più conveniente: stesso totale nei due modi.
    expect(scelteDiPagamento({ payModes: { acconto, ora: { ...ora, applied: false, discountCents: 0, totalCents: 22000 } } })).toBeNull();
    expect(scelteDiPagamento({ payModes: { acconto, ora: { ...ora, discountCents: 0, totalCents: 22000 } } })).toBeNull();
  });
});

describe("parametro «paga» dell'indirizzo e chiave del preventivo (gestionale 1.0.285)", () => {
  it("vale solo «ora»; ogni altro valore si scarta", async () => {
    const { leggiRicerca } = await import("./prenotazione");
    expect(leggiRicerca({ paga: "ora" }).paga).toBe("ora");
    for (const v of ["acconto", "x", "", "ORA", 1]) expect(leggiRicerca({ paga: v }).paga).toBeUndefined();
  });

  it("senza «paga» la chiave è quella di sempre (la prima schermata usa i dati del server), con «paga» è un'altra", async () => {
    const { chiavePreventivo } = await import("./prezzi");
    const base = { trip: { a: 1 } as never, categoria: "c", protezione: "p", extra: [], nascita: null, codice: undefined, lingua: "it" as never };
    expect(chiavePreventivo(base)).toEqual(["sito-quote", { a: 1 }, "c", "p", [], null, undefined, "it"]);
    expect(chiavePreventivo({ ...base, paga: undefined })).toEqual(chiavePreventivo(base));
    expect(chiavePreventivo({ ...base, paga: "ora" })).toHaveLength(9);
  });
});

describe("WhatsApp della sede con il messaggio pronto", () => {
  it("numero deciso da chi chiama, altrimenti il collegamento generale; testo codificato", () => {
    expect(hrefWhatsappSede("393920000000", "https://wa.me/390000", "Ciao, cerco un'auto")).toBe("https://wa.me/393920000000?text=Ciao%2C%20cerco%20un'auto");
    expect(hrefWhatsappSede(null, "https://wa.me/390000", "a&b")).toBe("https://wa.me/390000?text=a%26b");
  });
});

describe("totaleExtraDaRighe (18/12/2026): «Aggiunto: … in tutto»", () => {
  const righe = [
    { kind: "noleggio", code: null, totalCents: 15000 },
    { kind: "protezione", code: "SEGGIOLINO", totalCents: 999 },
    { kind: "extra", code: "SEGGIOLINO", totalCents: 3200 },
    { kind: "extra", code: "GUIDATORE", totalCents: 2500 },
    { kind: "extra", totalCents: 100 },
  ];
  it("prende l'importo della riga dell'extra giusto, non di un'altra riga con lo stesso codice", () => {
    expect(totaleExtraDaRighe(righe, "SEGGIOLINO")).toBe(3200);
    expect(totaleExtraDaRighe(righe, "GUIDATORE")).toBe(2500);
  });
  it("niente scritta senza righe, senza la riga dell'extra o senza codice", () => {
    expect(totaleExtraDaRighe(undefined, "SEGGIOLINO")).toBeNull();
    expect(totaleExtraDaRighe(righe, "NAVIGATORE")).toBeNull();
    expect(totaleExtraDaRighe(righe, "")).toBeNull();
  });
});

describe("fasceEta (18/12/2026): età nella ricerca, dal gestionale", () => {
  const rules = { driverAgeMin: 19, driverAgeMax: 86 } as WConfig["rules"];
  const giovani = { minAge: 18, maxAge: 20, dailyCents: 1500, maxPerRentalCents: null };
  const anziani = { minAge: 80, maxAge: null, dailyCents: 1000, maxPerRentalCents: 10000 };
  it("fasce con supplemento tagliate sui limiti online, in mezzo quella senza", () => {
    expect(fasceEta({ rules, ageSurcharges: [anziani, giovani] })).toEqual([
      { min: 19, max: 20, valore: 19 },
      { min: 21, max: 79, valore: null },
      { min: 80, max: 86, valore: 80 },
    ]);
  });
  it("senza supplementi, con supplementi a zero o senza catalogo: nessuna tendina", () => {
    expect(fasceEta({ rules })).toEqual([]);
    expect(fasceEta({ rules, ageSurcharges: [{ ...giovani, dailyCents: 0 }] })).toEqual([]);
    expect(fasceEta({ rules, ageSurcharges: [{ minAge: 0, maxAge: null, dailyCents: 100, maxPerRentalCents: null }] })).toEqual([]);
    expect(fasceEta(null)).toEqual([]);
  });
  it("supplemento fuori dai limiti online: ignorato", () => {
    expect(fasceEta({ rules, ageSurcharges: [{ minAge: 16, maxAge: 18, dailyCents: 500, maxPerRentalCents: null }] })).toEqual([]);
  });
  it("età nell'indirizzo: niente per la fascia predefinita, l'inizio per le altre", () => {
    // Due fasce senza supplemento (21–59 e 66–79) attorno a una con: la predefinita è la più larga.
    const fasce = fasceEta({ rules, ageSurcharges: [giovani, { minAge: 60, maxAge: 65, dailyCents: 500, maxPerRentalCents: null }] });
    expect(fasce.map((f) => [f.min, f.valore])).toEqual([[19, 19], [21, null], [60, 60], [66, null]]);
    const pred = fasciaScelta(fasce, "");
    expect(pred?.min).toBe(21);
    expect(etaPerIndirizzo(fasce, pred)).toBeUndefined();
    expect(etaPerIndirizzo(fasce, fasciaScelta(fasce, "66"))).toBe(66);
    expect(etaPerIndirizzo(fasce, fasciaScelta(fasce, "60"))).toBe(60);
    expect(etaPerIndirizzo(fasce, null)).toBeUndefined();
    expect(etaPerIndirizzo([], null)).toBeUndefined();
  });
  it("l'età dell'indirizzo arriva al gestionale solo se è l'inizio di una fascia con supplemento", () => {
    expect(leggiRicerca({ eta: "19" }).eta).toBe(19);
    expect(leggiRicerca({ eta: "abc" }).eta).toBeUndefined();
    const sede = { id: "11111111-1111-4111-8111-111111111111", code: "CAG" };
    const config = { rules, ageSurcharges: [giovani], branches: [sede] } as unknown as WConfig;
    const base = { da: "CAG", dal: "2027-01-10", al: "2027-01-12" };
    expect(viaggioDa({ ...base, eta: 19 }, config)!.trip).toMatchObject({ driverAge: 19 });
    expect(viaggioDa({ ...base, eta: 30 }, config)!.trip).not.toHaveProperty("driverAge");
    expect(viaggioDa(base, config)!.trip).not.toHaveProperty("driverAge");
  });
});

describe("fasciaScelta (revisione del 18/12/2026): due fasce senza supplemento", () => {
  const fasce = fasceEta({
    rules: { driverAgeMin: 19, driverAgeMax: 86 } as WConfig["rules"],
    ageSurcharges: [{ minAge: 21, maxAge: 24, dailyCents: 1000, maxPerRentalCents: null }],
  });
  it("le tre fasce hanno età minime diverse, e senza scelta vale la più ampia senza supplemento", () => {
    expect(fasce.map((f) => [f.min, f.max, f.valore])).toEqual([[19, 20, null], [21, 24, 21], [25, 86, null]]);
    expect(fasciaScelta(fasce, "")).toMatchObject({ min: 25, valore: null });
    expect(fasciaScelta(fasce, "abc")).toMatchObject({ min: 25 });
  });
  it("chi sceglie una fascia la ritrova: anche la prima senza supplemento", () => {
    expect(fasciaScelta(fasce, "19")).toMatchObject({ min: 19, max: 20, valore: null });
    expect(fasciaScelta(fasce, "21")).toMatchObject({ min: 21, valore: 21 });
    expect(fasciaScelta(fasce, "25")).toMatchObject({ min: 25, valore: null });
  });
  it("senza fasce non c'è niente da scegliere; `eta=` vuoto nell'indirizzo non diventa zero", () => {
    expect(fasciaScelta([], "19")).toBeNull();
    expect(leggiRicerca({ eta: "" }).eta).toBeUndefined();
  });
});
