/**
 * Niente a Google senza consenso (decisione del responsabile del 16/12/2026) e tag spento nell'anteprima. Finti `window` e
 * `document` minimi (ambiente node delle prove). La stessa cosa nel browser vero: scripts/prova-consenso.mjs.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const GA = "G-THX7GBFP8E";
const ADS = "AW-11360633325";
const no = { necessary: true, analytics: false, marketing: false } as const;
const si = { necessary: true, analytics: true, marketing: true } as const;

const memoria = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });

function paginaFinta({ hostname = "www.werentsrl.com", anteprima = false, percorso = "/", scelta = null as object | null, cookie = "" } = {}) {
  const locale = new Map<string, string>(scelta ? [["werent.consent", JSON.stringify(scelta)]] : []);
  const scheda = new Map<string, string>();
  const p = { aggiunti: [] as string[], locale, scheda, scritti: [] as string[], ricariche: 0, finestra: {} as Record<string, unknown> };
  const u = new URL(`https://${hostname}${percorso}`);
  p.finestra = {
    location: { hostname, pathname: u.pathname, search: u.search, href: u.href, origin: u.origin, reload: () => p.ricariche++ },
    localStorage: memoria(locale),
    sessionStorage: memoria(scheda),
    __WERENT__: { siteUrl: u.origin, anteprima },
  };
  vi.stubGlobal("window", p.finestra);
  vi.stubGlobal("document", {
    referrer: "",
    get cookie() {
      return cookie;
    },
    set cookie(v: string) {
      p.scritti.push(v);
    },
    createElement: () => ({}) as { src?: string },
    head: { appendChild: (el: { src?: string }) => p.aggiunti.push(el.src ?? "") },
  });
  return p;
}
type Pagina = ReturnType<typeof paginaFinta>;
const comandi = (p: Pagina) => ((p.finestra["dataLayer"] as ArrayLike<unknown>[]) ?? []).map((a) => Array.from(a));
const eventi = (p: Pagina) => comandi(p).filter((a) => a[0] === "event").map((a) => [a[1], (a[2] as { send_to: unknown }).send_to]);
const account = (p: Pagina) => comandi(p).filter((a) => a[0] === "config").map((a) => a[1]);
/** Come il banner: la scelta va nella memoria e poi si applica. */
async function scegli(p: Pagina, c: object) {
  const t = await import("./tracking");
  p.locale.set("werent.consent", JSON.stringify(c));
  t.applicaScelta(c as typeof si);
  return t;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/sito/conversione-ads");
  vi.doUnmock("@/lib/sito/consenso-google");
  vi.resetModules();
});

/** Conversione Ads accesa con valori inventati (nella configurazione vera oggi è spenta). */
const ETICHETTA = "EtichettaInventata1";
const conConversione = (id = ADS) =>
  vi.doMock("@/lib/sito/conversione-ads", () => ({ CONVERSIONE: { account: id, sendTo: `${id}/${ETICHETTA}` } }));

describe("tag Google e anteprima", () => {
  it.each([["valore scritto dal server", true], ["solo l'indirizzo", false]])("anteprima (%s): niente tag nemmeno accettando", async (_, anteprima) => {
    const p = paginaFinta({ hostname: "anteprima.werentsrl.com", anteprima });
    const t = await scegli(p, si);
    expect(t.tagSpentoNellAnteprima()).toBe(true);
    expect(p.aggiunti).toHaveLength(0);
  });
});

describe("niente a Google senza consenso", () => {
  it("prima della scelta e con «Solo necessari»: nessuno script, nessun comando, nessun evento", async () => {
    const p = paginaFinta({ percorso: "/?gclid=A" });
    const t = await import("./tracking");
    const prova = () => {
      t.loadGoogleTag(t.readConsent() ?? t.SOLO_NECESSARI);
      t.trackEvent("click_phone");
      t.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
      expect(p.aggiunti).toEqual([]);
      expect(p.finestra["dataLayer"]).toBeUndefined();
      expect([...p.scheda.keys()]).toEqual([]);
    };
    t.captureUtm();
    prova();
    await scegli(p, no);
    prova();
  });

  it("sole statistiche: solo Analytics, Ads non si configura e i codici dell'annuncio non escono", async () => {
    const p = paginaFinta({ percorso: "/furgoni?gclid=A&gbraid=B&wbraid=C&utm_source=google" });
    const t = await scegli(p, { ...no, analytics: true });
    t.trackEvent("click_phone");
    t.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
    expect(p.aggiunti).toEqual([`https://www.googletagmanager.com/gtag/js?id=${GA}`]);
    expect(account(p)).toEqual([GA]);
    expect(eventi(p)).toEqual([["click_phone", [GA]], ["purchase", GA]]);
    expect(JSON.stringify(comandi(p))).not.toMatch(/AW-|gclid|gbraid|wbraid|"ad_storage":"granted"/);
    expect(comandi(p)).toContainEqual(["config", GA, { page_location: "https://www.werentsrl.com/furgoni?utm_source=google" }]);
    expect([...p.scheda.keys()]).toEqual([]);
    // (18/12/2026, A2) Il segno «già contata» sta nella memoria del browser: regge anche un altro giorno.
    expect([...p.locale.keys()].sort()).toEqual(["werent.consent", "werent.conversions"]);
  });

  it("sola pubblicità: solo Ads, e la provenienza si salva", async () => {
    const p = paginaFinta({ percorso: "/?gclid=A" });
    const t = await scegli(p, { ...no, marketing: true });
    t.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
    expect(p.aggiunti).toEqual([`https://www.googletagmanager.com/gtag/js?id=${ADS}`]);
    expect(account(p)).toEqual([ADS]);
    // (18/12/2026, A2) Conversione accesa: un evento ad Ads con l'etichetta della «Prenotazione sito».
    expect(eventi(p)).toEqual([["conversion", "AW-11360633325/7kGKCPCOpbMdEO2Dlqkq"]]);
    expect(JSON.stringify(comandi(p))).not.toContain(GA);
    expect(p.scheda.get("werent.attribution")).toBe('{"gclid":"A"}');
  });

  it("accettando a metà percorso la provenienza della pagina si salva e va con la prenotazione", async () => {
    const p = paginaFinta({ percorso: "/?gclid=A&gbraid=B&wbraid=C&utm_source=google&utm_medium=cpc&utm_campaign=x" });
    const t = await import("./tracking");
    t.captureUtm();
    expect(t.attribuzionePrenotazione()).toEqual({});
    expect(t.attributionParams()).toEqual({});
    // Dentro la stessa pagina l'indirizzo cambia prima della scelta.
    (p.finestra["location"] as { search: string }).search = "";
    await scegli(p, si);
    expect(t.attribuzionePrenotazione()).toEqual({ gclid: "A", gbraid: "B", wbraid: "C", utmSource: "google", utmMedium: "cpc", utmCampaign: "x" });
    expect(p.scheda.has("werent.utm")).toBe(true);
  });

  it("rifiuto: la provenienza tenuta nella pagina si dimentica", async () => {
    const p = paginaFinta({ percorso: "/?gclid=A" });
    const t = await import("./tracking");
    t.captureUtm();
    await scegli(p, no);
    (p.finestra["location"] as { search: string }).search = "";
    await scegli(p, si);
    expect(t.attribuzionePrenotazione()).toEqual({});
  });

  it("revoca: memorie e cookie cancellati, pagina ricaricata, nessun altro evento", async () => {
    const p = paginaFinta({ percorso: "/?gclid=A&utm_source=g", cookie: "_ga=1; _ga_THX7GBFP8E=2; _gcl_au=3; _gcl_aw=4; altro=5" });
    const t = await scegli(p, si);
    t.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
    expect([...p.scheda.keys()].sort()).toEqual(["werent.attribution", "werent.utm"]);
    expect(p.locale.has("werent.conversions")).toBe(true);
    const prima = comandi(p).length;
    await scegli(p, no);
    t.trackEvent("click_phone");
    t.trackBookingConversion({ reservationCode: "WR-2", value: 10 });
    expect(comandi(p)).toHaveLength(prima);
    expect([...p.scheda.keys()]).toEqual([]);
    expect([...p.locale.keys()]).toEqual(["werent.consent"]);
    expect(p.ricariche).toBe(1);
    expect(p.finestra[`ga-disable-${GA}`]).toBe(true);
    const tolti = new Set(p.scritti.map((s) => s.split("=")[0]));
    expect([...tolti].sort()).toEqual(["_ga", "_ga_THX7GBFP8E", "_gcl_au", "_gcl_aw"]);
    expect(p.scritti).toContain("_ga=; path=/; max-age=0; domain=.werentsrl.com");
  });

  it("revoca della sola pubblicità: restano le statistiche, con i loro cookie", async () => {
    const p = paginaFinta({ percorso: "/?gclid=A", cookie: "_ga=1; _gcl_au=3" });
    const t = await scegli(p, si);
    await scegli(p, { ...no, analytics: true });
    expect(new Set(p.scritti.map((s) => s.split("=")[0]))).toEqual(new Set(["_gcl_au"]));
    expect(p.ricariche).toBe(1);
    expect(p.scheda.has("werent.attribution")).toBe(false);
    t.trackEvent("click_phone");
    expect(eventi(p)).toEqual([["click_phone", [GA]]]);
  });

  it("revoca in un'altra scheda: vale subito anche qui", async () => {
    const p = paginaFinta();
    const t = await scegli(p, si);
    p.locale.set("werent.consent", JSON.stringify(no));
    t.trackEvent("click_phone");
    expect(eventi(p)).toEqual([]);
  });

  it("conversione: accettando sulla conferma parte una volta sola, una voce alla volta", async () => {
    conConversione();
    const p = paginaFinta();
    const t = await import("./tracking");
    const conferma = () => t.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
    conferma();
    await scegli(p, { ...no, analytics: true });
    conferma();
    conferma();
    await scegli(p, si);
    conferma();
    conferma();
    expect(eventi(p).map((e) => e[0])).toEqual(["purchase", "conversion"]);
    expect(p.aggiunti).toHaveLength(1);
    expect(account(p)).toEqual([GA, ADS]);
    // Pagina ricaricata: la memoria della scheda ricorda.
    vi.resetModules();
    const dopo = await scegli(p, si);
    dopo.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
    expect(eventi(p).map((e) => e[0])).toEqual(["purchase", "conversion"]);
  });
});

describe("pulsante del banner premuto prima che il codice sia pronto", () => {
  const prova = async (scelta: string | null, dentro = true) => {
    const { SCRIPT_CONSENSO, sceltaAnticipata } = await import("./tracking");
    const finestra: Record<string, unknown> = {};
    const dati: Record<string, string> = {};
    let clic: (e: unknown) => void = () => {};
    vi.stubGlobal("window", finestra);
    const doc = { documentElement: { dataset: dati }, addEventListener: (_: string, f: typeof clic) => (clic = f) };
    new Function("window", "document", "localStorage", SCRIPT_CONSENSO)(finestra, doc, { getItem: () => null });
    if (scelta) clic({ target: { closest: () => (dentro ? { dataset: { scelta } } : null) } });
    return { anticipata: sceltaAnticipata(), nascosto: dati["consenso"] === "dato", seconda: sceltaAnticipata(), tag: "dataLayer" in finestra };
  };
  it("«Accetta» e «Solo necessari» trattati allo stesso modo; nessun tag; si legge una volta sola", async () => {
    expect(await prova("tutti")).toEqual({ anticipata: "tutti", nascosto: true, seconda: null, tag: false });
    expect(await prova("necessari")).toEqual({ anticipata: "necessari", nascosto: true, seconda: null, tag: false });
    expect(await prova("altro")).toEqual({ anticipata: "altro", nascosto: false, seconda: null, tag: false });
    expect(await prova("tutti", false)).toEqual({ anticipata: null, nascosto: false, seconda: null, tag: false });
    expect((await prova(null)).anticipata).toBeNull();
  });
});

describe("conversione Google Ads (incarico della notte 16-17/12/2026)", () => {
  it("(18/12/2026, A2 e regola B1) accesa con ID ed etichetta di Alessio Biddiri, che non si cambiano mai; con tutto accettato partono purchase e conversione, una volta", async () => {
    const { CONVERSIONE, CONVERSIONE_ADS } = await import("./sito/conversione-ads");
    expect(CONVERSIONE_ADS).toEqual({ id: "AW-11360633325", etichetta: "7kGKCPCOpbMdEO2Dlqkq" });
    expect(CONVERSIONE?.sendTo).toBe("AW-11360633325/7kGKCPCOpbMdEO2Dlqkq");
    const p = paginaFinta();
    const t = await scegli(p, si);
    const dettagli = { sede: "LIN", tipo: "furgone" as const, pagamento: "ora" as const, categoria: "VAN-M", modello: "Fiat Ducato o simile" };
    t.trackBookingConversion({ reservationCode: "WR-1", value: 310.5, dettagli });
    t.trackBookingConversion({ reservationCode: "WR-1", value: 310.5, dettagli });
    expect(eventi(p)).toEqual([["purchase", GA], ["conversion", "AW-11360633325/7kGKCPCOpbMdEO2Dlqkq"]]);
    const [purchase, conversione] = comandi(p).filter((a) => a[0] === "event").map((a) => a[2] as Record<string, unknown>);
    expect(purchase).toMatchObject({ transaction_id: "WR-1", value: 310.5, currency: "EUR", sede: "LIN", tipo: "furgone", pagamento: "ora" });
    expect(purchase!["items"]).toEqual([{ item_id: "VAN-M", item_name: "Fiat Ducato o simile", item_category: "furgone", item_variant: "LIN", price: 310.5, quantity: 1 }]);
    // Ad Ads solo importo, valuta e codice.
    expect(conversione).toEqual({ transaction_id: "WR-1", value: 310.5, currency: "EUR", send_to: "AW-11360633325/7kGKCPCOpbMdEO2Dlqkq" });
    // Pagina riaperta un altro giorno (scheda nuova, stessa memoria del browser): non si conta di nuovo.
    p.scheda.clear();
    vi.resetModules();
    const dopo = await scegli(p, si);
    dopo.trackBookingConversion({ reservationCode: "WR-1", value: 310.5, dettagli });
    expect(eventi(p)).toHaveLength(2);
  });

  it("(A2) i dettagli dell'acquisto si ritrovano con il codice del blocco e non contengono dati della persona", async () => {
    const p = paginaFinta();
    const t = await scegli(p, si);
    expect(t.dettagliAcquisto("h1")).toBeNull();
    t.ricordaAcquisto("h1", { sede: "CAG", tipo: "auto", pagamento: "al ritiro", categoria: "ECO", modello: "Fiat Panda o simile" });
    expect(t.dettagliAcquisto("h1")).toEqual({ sede: "CAG", tipo: "auto", pagamento: "al ritiro", categoria: "ECO", modello: "Fiat Panda o simile" });
    expect(t.dettagliAcquisto("h2")).toBeNull();
    expect(p.scheda.get("werent.acquisti")).not.toMatch(/@|nome|email|telefono/i);
  });

  it("(A5) sede di un clic su telefono o WhatsApp: collegamento, pagina, ricerca, numero", async () => {
    const p = paginaFinta();
    const t = await scegli(p, si);
    expect(t.sedeDelContatto("OLB", "/sedi/lin", "?da=CAG", "+39 392 899 3220")).toBe("OLB");
    // Dal piede della pagina di Linate, il numero della Sardegna resta della Sardegna; e viceversa.
    expect(t.sedeDelContatto(null, "/en/sedi/lin", "", "+39 389 286 5597")).toBe("CAG");
    expect(t.sedeDelContatto(null, "/sedi/olb", "", "+39 392 899 3220")).toBe("LIN");
    expect(t.sedeDelContatto(null, "/sedi/olb", "", "+39 389 286 5597")).toBe("OLB");
    expect(t.sedeDelContatto(null, "/sedi/xyz", "?da=ABC", "+39 389 286 5597")).toBe("CAG");
    expect(t.sedeDelContatto(null, "/furgoni", "?da=olb&gclid=x", "+39 389 286 5597")).toBe("OLB");
    expect(t.sedeDelContatto(null, "/", "", "393928993220")).toBe("LIN");
    expect(t.sedeDelContatto(null, "/", "", "393892865597")).toBe("CAG");
    expect(t.sedeDelContatto("generale", "/contatti", "?da=%3Cx%3E", "")).toBe("CAG");
  });

  it("(A6) vista pagina a ogni cambio: solo a GA4, solo con le statistiche, mai con i codici personali o degli annunci non accettati", async () => {
    const p = paginaFinta({ percorso: "/prenotazione/WR-9?t=SEGRETO" });
    vi.stubGlobal("document", { ...(globalThis as unknown as { document: object }).document, title: "La tua prenotazione" });
    const t = await scegli(p, { ...no, analytics: true });
    t.vistaPagina("https://www.werentsrl.com/furgoni?gclid=A&utm_source=g");
    const viste = comandi(p).filter((a) => a[0] === "event" && a[1] === "page_view").map((a) => a[2]);
    expect(viste).toEqual([{ page_location: "https://www.werentsrl.com/prenotazione/WR-9", page_title: "La tua prenotazione", page_referrer: "https://www.werentsrl.com/furgoni?utm_source=g", send_to: GA }]);
    const q = paginaFinta({ percorso: "/furgoni" });
    const senza = await scegli(q, { ...no, marketing: true });
    senza.vistaPagina(null);
    expect(comandi(q).filter((a) => a[1] === "page_view")).toEqual([]);
  });

  it.each([
    [{ id: null, etichetta: null }, null],
    [{ id: "AW-11360633325", etichetta: null }, null],
    [{ id: null, etichetta: "EtichettaInventata1" }, null],
    [{ id: "11360633325", etichetta: "EtichettaInventata1" }, null],
    [{ id: "AW-11360633325", etichetta: "con spazi dentro" }, null],
    [{ id: "AW-11360633325", etichetta: "corta" }, null],
    [{ id: "AW-11360633325/x", etichetta: "EtichettaInventata1" }, null],
    [{ id: " AW-11360633325 ", etichetta: "Etichetta_Inventata-1" }, "AW-11360633325/Etichetta_Inventata-1"],
  ])("%j → %s", async (c, atteso) => {
    const { destinazioneConversione } = await import("./sito/conversione-ads");
    expect(destinazioneConversione(c)?.sendTo ?? null).toBe(atteso);
  });

  it("accesa: un solo evento ad Ads con importo, valuta e codice; il purchase va solo a GA4; nessun dato della persona", async () => {
    conConversione();
    const p = paginaFinta();
    const t = await scegli(p, si);
    t.trackBookingConversion({ reservationCode: "WR-2026-000123", value: 245.5 });
    t.trackBookingConversion({ reservationCode: "WR-2026-000123", value: 245.5 });
    const ev = comandi(p).filter((a) => a[0] === "event");
    expect(ev).toEqual([
      ["event", "purchase", { transaction_id: "WR-2026-000123", value: 245.5, currency: "EUR", send_to: GA }],
      ["event", "conversion", { transaction_id: "WR-2026-000123", value: 245.5, currency: "EUR", send_to: `${ADS}/${ETICHETTA}` }],
    ]);
    expect(Object.keys(ev[1]![2] as object).sort()).toEqual(["currency", "send_to", "transaction_id", "value"]);
  });

  it("accesa ma senza consenso alla pubblicità: niente ad Ads; account diverso: si configura solo con il consenso", async () => {
    conConversione("AW-999999999");
    const p = paginaFinta();
    const t = await scegli(p, { ...no, analytics: true });
    t.trackBookingConversion({ reservationCode: "WR-3", value: 10 });
    expect(eventi(p)).toEqual([["purchase", GA]]);
    expect(account(p)).toEqual([GA]);
    await scegli(p, si);
    t.trackBookingConversion({ reservationCode: "WR-3", value: 10 });
    expect(account(p)).toEqual([GA, ADS, "AW-999999999"]);
    expect(eventi(p)).toEqual([["purchase", GA], ["conversion", "AW-999999999/" + ETICHETTA]]);
  });
});

describe("interruttori della misurazione (A3 e provenienza, 18/12/2026)", () => {
  it("oggi sono spenti tutti e due: l'informativa pubblicata promette «niente a Google senza consenso»", async () => {
    const { TAG_SEMPRE, PROVENIENZA_SEMPRE } = await import("./sito/consenso-google");
    // Chi li accende cambia nello stesso commit i testi `sito.legale.misura.*` nelle 9 lingue (docs/consenso-sempre-caricato.md).
    expect({ TAG_SEMPRE, PROVENIENZA_SEMPRE }).toEqual({ TAG_SEMPRE: false, PROVENIENZA_SEMPRE: false });
    expect((await import("./sito/consenso-google")).PAGINA_DI_ARRIVO).toBe(false);
  });

  it("tag sempre caricato: tutto negato con wait_for_update, poi l'aggiornamento alla scelta; niente ricarica alla revoca", async () => {
    vi.doMock("@/lib/sito/consenso-google", () => ({ TAG_SEMPRE: true, PROVENIENZA_SEMPRE: false, PAGINA_DI_ARRIVO: false }));
    const p = paginaFinta({ percorso: "/furgoni?gclid=A&utm_source=g" });
    const t = await import("./tracking");
    t.loadGoogleTag(t.SOLO_NECESSARI);
    const consensi = () => comandi(p).filter((a) => a[0] === "consent").map((a) => [a[1], a[2]]);
    const negato = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" };
    expect(consensi()).toEqual([["default", { ...negato, wait_for_update: 500 }]]);
    expect(comandi(p)).toContainEqual(["set", "ads_data_redaction", true]);
    expect(account(p)).toEqual([GA, ADS]);
    expect(p.aggiunti).toHaveLength(1);
    // I codici degli annunci non escono finché la pubblicità non è accettata; la provenienza non si salva.
    expect(comandi(p)).toContainEqual(["config", GA, { page_location: "https://www.werentsrl.com/furgoni?utm_source=g" }]);
    expect([...p.scheda.keys()]).toEqual([]);
    await scegli(p, si);
    expect(consensi().at(-1)).toEqual(["update", { ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted", analytics_storage: "granted" }]);
    expect(comandi(p)).toContainEqual(["set", "ads_data_redaction", false]);
    await scegli(p, no);
    expect(consensi().at(-1)).toEqual(["update", negato]);
    expect(p.ricariche).toBe(0);
    expect(p.aggiunti).toHaveLength(1);
    // Anche da negato gli eventi partono: Google li riceve senza cookie e li usa solo per le stime.
    t.trackBookingConversion({ reservationCode: "WR-7", value: 10 });
    expect(eventi(p).map((e) => e[0])).toEqual(["purchase", "conversion"]);
  });

  it("provenienza sempre: si salva nella scheda e va con la prenotazione anche senza il sì alla pubblicità", async () => {
    vi.doMock("@/lib/sito/consenso-google", () => ({ TAG_SEMPRE: false, PROVENIENZA_SEMPRE: true, PAGINA_DI_ARRIVO: false }));
    const p = paginaFinta({ percorso: "/sedi/lin?gclid=A&utm_source=google&utm_campaign=lin" });
    const t = await scegli(p, no);
    expect(p.scheda.get("werent.attribution")).toBe('{"gclid":"A","utm_source":"google","utm_campaign":"lin"}');
    expect(t.attribuzionePrenotazione()).toEqual({ gclid: "A", utmSource: "google", utmCampaign: "lin" });
    // A Google niente: il tag resta spento.
    expect(comandi(p)).toEqual([]);
  });
});

describe("pagina di arrivo, parola chiave e annuncio (gestionale 1.0.284)", () => {
  it("con il sì alla pubblicità vanno con la prenotazione: prima pagina vista, solo i parametri utm", async () => {
    vi.doMock("@/lib/sito/consenso-google", () => ({ TAG_SEMPRE: false, PROVENIENZA_SEMPRE: false, PAGINA_DI_ARRIVO: true }));
    const p = paginaFinta({ percorso: "/sedi/lin?gclid=A&utm_source=google&utm_term=noleggio+linate&utm_content=annuncio-a&da=LIN" });
    const t = await scegli(p, si);
    expect(t.attribuzionePrenotazione()).toMatchObject({
      gclid: "A",
      utmTerm: "noleggio linate",
      utmContent: "annuncio-a",
      landingPage: "/sedi/lin?utm_source=google&utm_term=noleggio+linate&utm_content=annuncio-a",
    });
  });

  it("oggi la pagina di arrivo è spenta: parola chiave e annuncio partono, la pagina no", async () => {
    const p = paginaFinta({ percorso: "/sedi/lin?utm_term=x&utm_content=y" });
    const t = await scegli(p, si);
    expect(t.attribuzionePrenotazione()).toEqual({ utmTerm: "x", utmContent: "y" });
    expect([...p.scheda.keys()]).not.toContain("werent.arrivo");
  });

  it("senza il sì alla pubblicità niente si salva e niente parte", async () => {
    vi.doMock("@/lib/sito/consenso-google", () => ({ TAG_SEMPRE: false, PROVENIENZA_SEMPRE: false, PAGINA_DI_ARRIVO: true }));
    const p = paginaFinta({ percorso: "/sedi/lin?utm_term=x" });
    const t = await scegli(p, { necessary: true, analytics: true, marketing: false });
    expect(t.attribuzionePrenotazione()).toEqual({});
    expect([...p.scheda.keys()].filter((k) => k.includes("arrivo"))).toEqual([]);
  });

  it("una pagina privata non diventa mai pagina di arrivo", async () => {
    vi.doMock("@/lib/sito/consenso-google", () => ({ TAG_SEMPRE: false, PROVENIENZA_SEMPRE: false, PAGINA_DI_ARRIVO: true }));
    const p = paginaFinta({ percorso: "/prenotazione/WR-123?t=segreto&utm_source=email" });
    const t = await scegli(p, si);
    expect(t.attribuzionePrenotazione().landingPage).toBeUndefined();
    expect(JSON.stringify([...p.scheda.entries()])).not.toContain("WR-123");
  });

  it("dettagli dell'acquisto: dalla scheda, altrimenti dal riepilogo del gestionale", async () => {
    const p = paginaFinta({ percorso: "/prenotazione/esito" });
    const t = await scegli(p, si);
    expect(t.dettagliAcquisto("h1", null)).toBeNull();
    expect(t.dettagliAcquisto("h1", { pickupBranch: "LIN", categoryCode: "VAN", isCommercial: true, payNowFull: true })).toEqual({ sede: "LIN", tipo: "furgone", pagamento: "ora", categoria: "VAN", modello: "VAN" });
    t.ricordaAcquisto("h1", { sede: "CAG", tipo: "auto", pagamento: "al ritiro", categoria: "ECONOMY", modello: "Fiat Panda" });
    expect(t.dettagliAcquisto("h1", { pickupBranch: "LIN", categoryCode: "VAN", isCommercial: true, payNowFull: true })?.modello).toBe("Fiat Panda");
  });
});
