// Le prove della produzione devono accorgersi dei guasti e distinguere «sito rotto» da «gestionale non pronto».
import { describe, expect, it } from "vitest";

import { FRANCHIGIE_MANCANTI, PAGINE, RIMANDI, controlla, controllaGestionale, leggiPrenotazioni, leggiRicerca } from "./prova-produzione.mjs";

const SITO = "https://www.werentsrl.com";
const catalogo = (e, l, m) => `onlineBooking:$R[9]={enabled:!${e},live:!${l},mode:"${m}"}`;
const auto = (dentro) => `<main id="contenuto">${dentro}</main>`;
const PREZZI = auto(`<div class="auto__prezzo">x</div>${catalogo(0, 0, "live")}`);

/** Sito finto sano; `cambi` sostituisce la risposta di un percorso (senza parametri). */
function sitoFinto(cambi = {}) {
  return async (u) => {
    const rimando = RIMANDI.find(([p]) => new URL(p, SITO).href === u);
    const p = new URL(u).pathname;
    if (cambi[p]) return cambi[p]();
    if (rimando) return new Response(null, { status: 301, headers: { location: rimando[1] } });
    if (p === "/robots.txt") return new Response(`User-agent: GPTBot\nDisallow: /\n\nUser-agent: Googlebot\nAllow: /\n\nSitemap: ${SITO}/sitemap.xml`);
    if (p === "/sitemap.xml") return new Response(`<loc>${SITO}/x</loc>`.repeat(540));
    if (p === "/prenota/auto") return new Response(PREZZI, { headers: { "x-robots-tag": "noindex" } });
    if (PAGINE.includes(p)) return new Response(`<link rel="canonical" href="${SITO}${p}"/>${'<link rel="alternate" hrefLang="x"/>'.repeat(10)}`);
    return new Response("", { status: 404 });
  };
}

describe("prove della produzione", () => {
  it("sito sano: nessun problema", async () => {
    expect(await controlla(sitoFinto())).toMatchObject({ sito: [], gestionale: [] });
  });

  it.each([
    ["home 500", { "/": () => new Response("", { status: 500 }) }, "/: risposta 500"],
    ["rimando al login", { "/": () => new Response(null, { status: 302, headers: { location: "https://gestionale.werentsrl.com/anteprima-accesso" } }) }, "/: risposta 302"],
    ["noindex", { "/furgoni": () => new Response("x", { headers: { "x-robots-tag": "noindex" } }) }, "/furgoni: X-Robots-Tag"],
    ["registrazione staff aperta", { "/auth": () => new Response("Nuovo operatore") }, "/auth: 200"],
    ["gclid perso", { "/noleggio-van": () => new Response(null, { status: 301, headers: { location: "/furgoni" } }) }, "/noleggio-van?gclid=prova: 301"],
    ["pagina delle auto rotta", { "/prenota/auto": () => new Response("", { status: 500 }) }, "/prenota/auto"],
  ])("sito rotto: %s", async (_, cambi, atteso) => {
    const e = await controlla(sitoFinto(cambi));
    expect(e.sito.join("\n")).toContain(atteso);
    expect(e.gestionale).toEqual([]);
  });

  it.each([
    ["non risponde", auto("avviso"), "nessun prezzo"],
    ["nessuna auto", auto('<div class="vuoto">'), "nessun prezzo"],
    ["chiave di prova", auto("siteTest:!0"), "PROVA"],
    ["prenotazioni spente", auto(`<div class="auto__prezzo">${catalogo(1, 1, "live")}`), "SPENTE"],
    ["franchigie da compilare", auto(`<div class="auto__prezzo">${catalogo(0, 0, "live")},rules:$R[3]={protectionRequired:!0},protections:$R[4]=[]`), "Tariffe → Protezioni"],
    ["Stripe di prova", auto(`<div class="auto__prezzo">${catalogo(0, 1, "test")}`), "pagamenti veri NON attivi"],
  ])("gestionale non pronto: %s", async (_, html, atteso) => {
    const e = await controlla(sitoFinto({ "/prenota/auto": () => new Response(html) }));
    expect(e.sito).toEqual([]);
    expect(e.gestionale.join("\n")).toContain(atteso);
  });

  it("vetrina accettata apposta: prenotazioni spente diventano una nota", async () => {
    const html = auto(`<div class="auto__prezzo">${catalogo(1, 1, "live")}`);
    const e = await controlla(sitoFinto({ "/prenota/auto": () => new Response(html) }), { prenotazioniSpenteOk: true });
    expect(e.gestionale).toEqual([]);
    expect(e.note.join("\n")).toContain("SPENTE");
  });

  it("protezione obbligatoria con almeno una vendibile, o non obbligatoria: nessun problema", async () => {
    for (const x of ["protectionRequired:!0,protections:$R[4]=[$R[5]={id:1}]", "protectionRequired:!1,protections:$R[4]=[]"]) {
      const html = auto(`<div class="auto__prezzo">${catalogo(0, 0, "live")},${x}`);
      expect((await controlla(sitoFinto({ "/prenota/auto": () => new Response(html) }))).gestionale).toEqual([]);
    }
  });

  it("prima di pubblicare: /config del gestionale vero, e senza risposta certa non si passa", async () => {
    const con = (c, status = 200) => controllaGestionale(async () => Response.json(c, { status }), "https://g.prova.test", "wr_finta");
    expect(await con({ rules: { protectionRequired: true }, protections: [] })).toEqual([FRANCHIGIE_MANCANTI]);
    expect(await con({ rules: { protectionRequired: true }, protections: [{ id: "x" }] })).toEqual([]);
    expect(await con({ rules: {}, protections: [] })).toEqual([]);
    expect((await con({}, 401)).join()).toContain("401");
    expect((await con({ rules: {} })).join()).toContain("NON verificate");
    expect((await controllaGestionale(fetch, "x", "")).join()).toContain("chiave assente");
    expect((await controllaGestionale(async () => Promise.reject(new Error("wr_finta")), "x", "wr_finta")).join()).not.toContain("wr_finta");
  });

  it("letture", () => {
    expect(leggiRicerca(200, "<html>errore")).toBe("rotta");
    // (18/12/2026) Il nome del nastro sta anche negli stili scritti dentro la pagina: conta solo il nastro vero.
    const stili = '<style id="stili-sito">.nastro-prenotazione-prova{color:red}</style><main id="contenuto">';
    expect(leggiRicerca(200, `${stili}<span class="auto__prezzo">1</span>`)).toBe("prezzi");
    expect(leggiRicerca(200, `${stili}<div class="nastro-prenotazione-prova" role="note">x</div><span class="auto__prezzo">1</span>`)).toBe("prova");
    expect(leggiRicerca(200, `${stili}<script>x={siteTest:!0}</script>`)).toBe("prova");
    expect(leggiPrenotazioni("niente")).toBe("illeggibili");
    expect(leggiPrenotazioni(catalogo(0, 1, "live"))).toBe("senza-pagamenti-veri");
  });
});
