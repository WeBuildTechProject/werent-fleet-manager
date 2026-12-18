/** Rimandi delle pagine del sito di prima e indirizzi pubblici del sito nuovo (messa online del 16/12/2026). */
import { describe, expect, it } from "vitest";

import { LINGUE } from "@/i18n/lingue";
import { linkLingue } from "@/i18n/seo-lingue";
import server from "@/server";

import { percorsoPrivato } from "./percorsi-privati";
import { rimandoPaginaDiPrima } from "./rimandi";
import { PAGINE_DI_PRIMA_RIMANDATE } from "./sitemap";

const SITO = "https://www.werentsrl.com";
const ENV = { SITE_URL: SITO, WERENT_API_URL: "https://gestionale.prova.test", ANTEPRIMA: "0" };
const chiedi = (indirizzo: string, init?: RequestInit) =>
  server.fetch(new Request(indirizzo.startsWith("/") ? `${SITO}${indirizzo}` : indirizzo, init), ENV, {});
const dove = (p: string) => rimandoPaginaDiPrima(new URL(p, SITO));

/** Tutte le rotte pubbliche del ramo `main` il 16/12/2026 che nel sito nuovo hanno cambiato indirizzo. */
const ROTTE: [string, string][] = [
  ["/flotta", "/"],
  ["/flotta?class=van", "/furgoni?class=van"],
  ["/flotta?class=business&gclid=Q", "/furgoni?class=business&gclid=Q"],
  // (18/12/2026, tabella A4 di Alessio Biddiri: gli annunci in corso. Nessuna riga si toglie mai.)
  ["/prenota?from=LIN&gclid=TEST", "/sedi/lin?da=LIN&gclid=TEST"],
  ["/prenota?from=CAG&gbraid=B&utm_source=google&utm_campaign=cag", "/sedi/cag?da=CAG&gbraid=B&utm_source=google&utm_campaign=cag"],
  ["/prenota?from=OLB&wbraid=W", "/sedi/olb?da=OLB&wbraid=W"],
  ["/prenota?from=lin&gclid=T", "/sedi/lin?da=lin&gclid=T"],
  ["/prenota?from=LIN&utm_content=lin_eng_rsa&gclid=T", "/en/sedi/lin?da=LIN&utm_content=lin_eng_rsa&gclid=T"],
  ["/prenota?from=LIN&ref=shuttle&gclid=T", "/en/sedi/lin?da=LIN&ref=shuttle&gclid=T"],
  ["/prenota?from=CAG&ref=noqueues", "/en/sedi/cag?da=CAG&ref=noqueues"],
  ["/prenota?from=LIN&utm_content=engine&gclid=T", "/sedi/lin?da=LIN&utm_content=engine&gclid=T"],
  ["/prenota?from=CAG&class=business&gclid=TEST", "/furgoni?da=CAG&class=business&gclid=TEST"],
  ["/prenota?class=business&from=LIN&ref=rates", "/en/furgoni?class=business&da=LIN&ref=rates"],
  ["/prenota?from=XXX&gclid=T", "/?da=XXX&gclid=T"],
  ["/prenota?gclid=T&utm_term=noleggio%20auto", "/?gclid=T&utm_term=noleggio%20auto"],
  ["/offerte?gclid=T", "/?gclid=T"],
  ["/veicoli-commerciali?ref=furgoni&gclid=T", "/furgoni?ref=furgoni&gclid=T"],
  ["/veicoli-commerciali?ref=mensile&gclid=T", "/mensile?ref=mensile&gclid=T"],
  ["/noleggio-van?ref=mensile", "/mensile?ref=mensile"],
  ["/milano/linate", "/sedi/lin"],
  ["/milano/linate?gclid=T", "/sedi/lin?gclid=T"],
  ["/noleggio-auto/lin-aeroporto?gclid=T", "/sedi/lin?gclid=T"],
  ["/milan/linate?gclid=T", "/en/sedi/lin?gclid=T"],
  ["/noleggio-auto/cag-aeroporto", "/sedi/cag"],
  ["/werent/cagliari?gclid=T", "/sedi/cag?gclid=T"],
  ["/furgoni/cagliari?gclid=T", "/furgoni?da=CAG&gclid=T"],
  ["/furgoni/linate", "/furgoni?da=LIN"],
  ["/furgoni/linate?from=CAG&utm_source=g", "/furgoni?da=LIN&utm_source=g"],
  ["/werent?gclid=T", "/?gclid=T"],
  ["/flotta?class=economy", "/?class=economy"],
  ["/prenota", "/"],
  ["/noleggio-auto?gclid=A1&utm_term=auto%20olbia", "/?gclid=A1&utm_term=auto%20olbia"],
  ["/noleggio-van?gclid=A1", "/furgoni?gclid=A1"],
  ["/noleggio-veicoli-commerciali", "/furgoni"],
  ["/veicoli-commerciali", "/furgoni"],
  ["/business", "/aziende"],
  ["/dove-siamo", "/"],
  ["/area-clienti", "/"],
  ["/area-clienti/accedi", "/"],
  ["/auth", "/"],
  ["/gestionale", "/"],
  ["/gestionale/veicoli/123", "/"],
  // Maiuscole e barra finale, come rispondeva il sito di prima.
  ["/Flotta", "/"],
  ["/business/", "/aziende"],
];

describe("pagine del sito di prima", () => {
  it.each(ROTTE)("%s → 301 %s", async (prima, nuova) => {
    const r = await chiedi(prima);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(nuova);
    expect(r.headers.get("x-robots-tag")).toBeNull();
    // Mai un 301 senza scadenza: bloccherebbe il ritorno al sito di prima nei browser già passati.
    expect(r.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("/prenotazione da sola (annunci vecchi) va alla home con i parametri; le prenotazioni dei clienti restano dove sono", async () => {
    const r = await chiedi("/prenotazione?gclid=T");
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe("/?gclid=T");
    expect(dove("/prenotazione/")).toBe("/");
    expect(dove("/prenotazione/WR-1")).toBeNull();
  });

  it("la ricerca di prima arriva compilata, con i parametri della pubblicità", () => {
    expect(dove("/prenota?from=CAG&gclid=Z%2B1")).toBe("/sedi/cag?da=CAG&gclid=Z%2B1");
    expect(dove("/prenota?from=CAG&to=OLB&date_from=2027-03-01&time_from=10:00&date_to=2027-03-04&time_to=09:30&promo=X")).toBe(
      "/sedi/cag?da=CAG&a=OLB&dal=2027-03-01&oraDal=10:00&al=2027-03-04&oraAl=09:30&codice=X",
    );
    expect(dove("/prenota?to=OLB&date_from=2027-03-01")).toBe("/?a=OLB&dal=2027-03-01");
    expect(dove("/prenota?class=van&from=LIN")).toBe("/furgoni?class=van&da=LIN");
  });

  it("le altre pagine non si toccano (nemmeno i passi nuovi della prenotazione e i nomi strani)", () => {
    for (const p of ["/", "/furgoni", "/furgoni/olbia", "/sedi/lin", "/en/sedi/lin", "/mensile", "/prenota/auto", "/prenotazione/WR-1", "/prenotazione/esito", "/contatti", "/en/aziende", "/constructor", "/__proto__"])
      expect(dove(p)).toBeNull();
  });

  it("nessuna catena: la destinazione non è un altro rimando; le pagine tolte dalla sitemap ci sono tutte", () => {
    for (const [prima] of ROTTE) expect(dove(dove(prima)!)).toBeNull();
    for (const p of PAGINE_DI_PRIMA_RIMANDATE) expect(dove(p)).not.toBeNull();
  });
});

describe("indirizzo canonico", () => {
  it.each([
    ["https://werentsrl.com/flotta?gclid=1", `${SITO}/flotta?gclid=1`],
    ["http://werentsrl.com/", `${SITO}/`],
    ["http://www.werentsrl.com/contatti", `${SITO}/contatti`],
  ])("%s → 301 %s", async (da, a) => {
    const r = await chiedi(da);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(a);
  });
});

describe("sito pubblico: robots, sitemap, canonical e hreflang", () => {
  it("robots.txt aperto, con la sitemap di www e senza noindex", async () => {
    const r = await chiedi("/robots.txt");
    const t = await r.text();
    expect(r.status).toBe(200);
    expect(r.headers.get("x-robots-tag")).toBeNull();
    expect(t).toContain(`Sitemap: ${SITO}/sitemap.xml`);
    expect(t).not.toMatch(/^Disallow: \/\s*$/m);
  });

  it("sitemap: solo pagine di www, nessuna privata, nessun rimando, 9 lingue più x-default", async () => {
    const r = await chiedi("/sitemap.xml");
    const x = await r.text();
    expect(r.headers.get("x-robots-tag")).toBeNull();
    const loc = [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!));
    expect(loc.length).toBeGreaterThan(500);
    for (const u of loc) {
      expect(u.origin).toBe(SITO);
      expect(percorsoPrivato(u.pathname)).toBe(false);
      expect(rimandoPaginaDiPrima(u)).toBeNull();
    }
    expect(x.match(/hreflang=/g)).toHaveLength(loc.length * (LINGUE.length + 1));
    expect(x).not.toContain("anteprima");
  });

  it("canonical alla pagina stessa e hreflang uguali in tutte le lingue", () => {
    const alternati = (l: (typeof LINGUE)[number]) => linkLingue("/aziende", l.codice).filter((x) => x.rel === "alternate");
    expect(linkLingue("/aziende", "en")[0]!.href).toBe(`${SITO}/en/aziende`);
    expect(linkLingue("/", "it")[0]!.href).toBe(`${SITO}/`);
    for (const l of LINGUE) expect(alternati(l)).toEqual(alternati(LINGUE[0]!));
    expect(alternati(LINGUE[0]!)).toHaveLength(LINGUE.length + 1);
  });

  it("l'indirizzo tecnico di Cloudflare non si indicizza", async () => {
    const r = await chiedi("https://prova.workers.dev/sitemap.xml");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });
});

describe("insieme al limite delle richieste (src/lib/limite-corpo.ts)", () => {
  const grande = { method: "POST", body: "a".repeat(64 * 1024 + 1) };

  it("corpo troppo grande: 413 con le intestazioni di sicurezza, anche sulle pagine di prima", async () => {
    for (const p of ["/flotta", "/auth", "/gestionale", "/_serverFn/x"]) {
      const r = await chiedi(p, grande);
      expect([p, r.status, r.headers.get("location")]).toEqual([p, 413, null]);
      expect(r.headers.get("content-security-policy")).toContain("default-src 'self'");
      expect(r.headers.get("strict-transport-security")).toBeTruthy();
      expect(r.headers.get("cache-control")).toContain("no-store");
    }
    expect((await chiedi("https://prova.workers.dev/flotta", grande)).headers.get("x-robots-tag")).toContain("noindex");
  });

  it("l'indirizzo canonico viene prima del limite; HEAD si rimanda come GET", async () => {
    const r = await chiedi("http://werentsrl.com/flotta", grande);
    expect([r.status, r.headers.get("location")]).toEqual([301, `${SITO}/flotta`]);
    const h = await chiedi("/flotta?gclid=1", { method: "HEAD" });
    expect([h.status, h.headers.get("location")]).toEqual([301, "/?gclid=1"]);
  });
});
