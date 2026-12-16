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
    expect([...p.scheda.keys()]).toEqual(["werent.conversions"]);
  });

  it("sola pubblicità: solo Ads, e la provenienza si salva", async () => {
    const p = paginaFinta({ percorso: "/?gclid=A" });
    const t = await scegli(p, { ...no, marketing: true });
    t.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
    expect(p.aggiunti).toEqual([`https://www.googletagmanager.com/gtag/js?id=${ADS}`]);
    expect(account(p)).toEqual([ADS]);
    // Conversione spenta (oggi): nessun evento di acquisto verso Ads.
    expect(eventi(p)).toEqual([]);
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
    expect([...p.scheda.keys()].sort()).toEqual(["werent.attribution", "werent.conversions", "werent.utm"]);
    const prima = comandi(p).length;
    await scegli(p, no);
    t.trackEvent("click_phone");
    t.trackBookingConversion({ reservationCode: "WR-2", value: 10 });
    expect(comandi(p)).toHaveLength(prima);
    expect([...p.scheda.keys()]).toEqual([]);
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
  it("oggi è spenta: nel codice nessuna etichetta, con tutto accettato parte solo il purchase di GA4", async () => {
    const { CONVERSIONE, CONVERSIONE_ADS } = await import("./sito/conversione-ads");
    expect(CONVERSIONE_ADS).toEqual({ id: null, etichetta: null });
    expect(CONVERSIONE).toBeNull();
    const p = paginaFinta();
    const t = await scegli(p, si);
    t.trackBookingConversion({ reservationCode: "WR-1", value: 10 });
    expect(eventi(p)).toEqual([["purchase", GA]]);
    expect(JSON.stringify(comandi(p))).not.toMatch(/"conversion"|7kGKCPCOpbMdEO2Dlqkq/);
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
