import { describe, expect, it } from "vitest";

import { FRESCA_MS, INTESTAZIONE_INCOMPLETA, chiavePagina, conMemoriaPagine, daTenere, perIlRendering, rimandoConParametri, type MemoriaPagine } from "./cache-pagine";
import { percorsoPrivato } from "./percorsi-privati";
import { percorsoSicuro } from "./percorso-sicuro";
import { datiMancati, segnaDatoMancato } from "./sito/incompleta";

function memoriaFinta() {
  const dati = new Map<string, { corpo: string; headers: [string, string][] }>();
  const memoria: MemoriaPagine = {
    async match(chiave) {
      const v = dati.get(chiave);
      return v ? new Response(v.corpo, { headers: v.headers }) : undefined;
    },
    async put(chiave, risposta) {
      dati.set(chiave, { corpo: await risposta.text(), headers: [...risposta.headers.entries()] });
    },
  };
  return { dati, memoria };
}

const pagina = (segnaposto: string, testo: string, extra: Record<string, string> = {}) =>
  new Response(`<html><script nonce="${segnaposto}">1</script>${testo}</html>`, { headers: { "content-type": "text/html; charset=utf-8", ...extra } });
const ORA = Date.parse("2026-12-18T12:00:00Z");
const NONCE_A = "AAAAAAAAAAAAAAAAAAAAAAAA";
const NONCE_B = "BBBBBBBBBBBBBBBBBBBBBBBB";
let n = 0;
/** Come `nuovoNonce`: 24 caratteri, diverso a ogni costruzione. */
const nuovoSegnaposto = () => `Segnaposto${String(++n).padStart(14, "0")}`;
const base = { build: "b1", nuovoSegnaposto, attesaRinnovoMs: 0 };

describe("memoria delle pagine pubbliche (errori 503 del 18/12/2026)", () => {
  it("nella chiave e nel rendering restano solo il percorso e la sede `da`: annunci e parametri qualunque no", () => {
    const url = new URL("https://www.werentsrl.com/sedi/lin?utm_source=google&gclid=TEST&da=LIN&gbraid=x&a=1#su");
    expect(perIlRendering(url).toString()).toBe("https://www.werentsrl.com/sedi/lin?da=LIN");
    expect(chiavePagina(url, "b1")).toBe("https://www.werentsrl.com/__pagine/b1/sedi/lin?da=LIN");
    expect(chiavePagina(new URL("https://www.werentsrl.com/?gclid=A&utm_campaign=x"), "b1")).toBe(chiavePagina(new URL("https://www.werentsrl.com/?wbraid=B&x=1"), "b1"));
    expect(chiavePagina(new URL("https://www.werentsrl.com/"), "b1")).not.toBe(chiavePagina(new URL("https://www.werentsrl.com/"), "b2"));
    // (rilievo M4) Un parametro inventato, una sede non valida o doppia non creano pagine in più.
    for (const q of ["?x=1", "?x=2", "?da=<script>", "?da=LINATE", "?da=LIN&da=CAG", `?y=${"y".repeat(300)}`])
      expect(chiavePagina(new URL(`https://www.werentsrl.com/furgoni${q}`), "b1")).toBe("https://www.werentsrl.com/__pagine/b1/furgoni");
    // Percorso scritto con le percentuali: stessa pagina di quello normale.
    expect(chiavePagina(new URL("https://www.werentsrl.com/%63ontatti"), "b1", "/contatti")).toBe(chiavePagina(new URL("https://www.werentsrl.com/contatti"), "b1", "/contatti"));
    expect(url.searchParams.get("gclid")).toBe("TEST");
    // Sede in minuscolo: stessa pagina di quella in maiuscolo, come la legge il browser.
    expect(chiavePagina(new URL("https://www.werentsrl.com/furgoni?da=lin"), "b1")).toBe("https://www.werentsrl.com/__pagine/b1/furgoni?da=LIN");
    // (seconda revisione, N1) `#` e `?` scritti con le percentuali non finiscono sulla chiave di un'altra pagina.
    const contatti = chiavePagina(new URL("https://www.werentsrl.com/contatti"), "b1", "/contatti");
    for (const strano of ["/contatti%23", "/contatti%3Fda=OLB", "/%23", "/contatti%2Fx"]) {
      const k = chiavePagina(new URL(`https://www.werentsrl.com${strano}`), "b1", decodeURIComponent(strano));
      expect(new URL(k).hash).toBe("");
      expect(new URL(k).search).toBe("");
      expect(k).not.toBe(contatti);
      expect(k).not.toBe(chiavePagina(new URL("https://www.werentsrl.com/"), "b1", "/"));
    }
  });

  it("(seconda revisione, N2) il conto dei dati mancati sale solo sul server", () => {
    const prima = datiMancati();
    segnaDatoMancato();
    expect(datiMancati()).toBe(prima + 1);
  });

  it("(rilievo A2) il percorso privato si riconosce su quello decodificato", () => {
    expect(percorsoPrivato("/%70renota/auto")).toBe(false);
    for (const p of ["/%70renota/auto", "/en/%70renotazione/WR-1", "/PRENOTA/auto", "/%2570renota/x", "/Gestisci", "/de/CHECKIN/WR-1"]) {
      const sicuro = percorsoSicuro(p);
      expect(sicuro === null || percorsoPrivato(sicuro), p).toBe(true);
    }
    for (const p of ["/", "/furgoni", "/en/sedi/lin", "/aiuto/cauzione", "/prenotare-un-furgone"]) expect(percorsoPrivato(percorsoSicuro(p)!), p).toBe(false);
  });

  it("si tengono solo pagine riuscite, complete, HTML, senza cookie e non private", () => {
    expect(daTenere(pagina("s", "a"))).toBe(true);
    expect(daTenere(new Response("x", { status: 404, headers: { "content-type": "text/html" } }))).toBe(false);
    expect(daTenere(new Response(null, { status: 301, headers: { location: "/" } }))).toBe(false);
    expect(daTenere(pagina("s", "a", { "set-cookie": "s=1" }))).toBe(false);
    expect(daTenere(pagina("s", "a", { "cache-control": "private, no-store" }))).toBe(false);
    expect(daTenere(pagina("s", "a", { [INTESTAZIONE_INCOMPLETA]: "1" }))).toBe(false);
    expect(daTenere(new Response("{}", { headers: { "content-type": "application/json" } }))).toBe(false);
  });

  it("prima visita: costruisce e mette in memoria; seconda: dalla memoria, con un nonce suo e senza ricostruire", async () => {
    const { dati, memoria } = memoriaFinta();
    let giri = 0;
    const segnaposti: string[] = [];
    const chiedi = (nonce: string, url: string, ora = ORA) =>
      conMemoriaPagine({ ...base, url: new URL(url), nonce, memoria, ctx: null, ora, rendi: async (u, s) => (segnaposti.push(s), pagina(s, `giro ${++giri} ${u.search}`, { "cache-control": "no-cache" })) });
    const prima = await chiedi(NONCE_A, "https://www.werentsrl.com/?gclid=UNO");
    expect(prima.headers.get("x-werent-pagina")).toBe("nuova");
    expect(prima.headers.get("cache-control")).toBe("no-cache");
    const testoPrima = await prima.text();
    expect(testoPrima).toContain(`nonce="${NONCE_A}"`);
    expect(testoPrima).not.toContain(segnaposti[0]);
    expect(testoPrima).not.toContain("UNO");
    expect([...dati.values()][0]!.corpo).toContain(segnaposti[0]);

    const seconda = await chiedi(NONCE_B, "https://www.werentsrl.com/?gclid=DUE&utm_source=google", ORA + 60_000);
    expect(seconda.headers.get("x-werent-pagina")).toBe("memoria");
    expect(seconda.headers.get("cache-control")).toBe("no-cache");
    for (const h of ["x-werent-creata", "x-werent-cc", "x-werent-segnaposto"]) expect(seconda.headers.has(h)).toBe(false);
    const testo = await seconda.text();
    expect(testo).toContain(`nonce="${NONCE_B}"`);
    expect(testo).not.toContain(segnaposti[0]);
    expect(testo).toContain("giro 1");
    expect(giri).toBe(1);
  });

  it("(rilievo M1) il segnaposto cambia a ogni costruzione: un testo con un segnaposto vecchio non riceve il nonce", async () => {
    const { memoria } = memoriaFinta();
    const visti: string[] = [];
    const chiedi = (percorso: string) =>
      conMemoriaPagine({ ...base, url: new URL(`https://www.werentsrl.com${percorso}`), nonce: NONCE_A, memoria, ctx: null, ora: ORA, rendi: async (_u, s) => (visti.push(s), pagina(s, `<script nonce="${visti[0]}">cattivo</script>`)) });
    await chiedi("/uno");
    const due = await (await chiedi("/due")).text();
    expect(visti[0]).not.toBe(visti[1]);
    expect(due).toContain(`<script nonce="${visti[0]}">cattivo</script>`);
    expect(due.match(new RegExp(NONCE_A, "g"))).toHaveLength(1);
  });

  it("dopo 15 minuti serve ancora quella in memoria e la rinnova in sottofondo, una volta sola; oltre le 24 ore la ricostruisce", async () => {
    const { memoria } = memoriaFinta();
    let giri = 0;
    const attese: Promise<unknown>[] = [];
    const chiedi = (ora: number) =>
      conMemoriaPagine({ ...base, url: new URL("https://www.werentsrl.com/furgoni"), nonce: NONCE_A, memoria, ctx: { waitUntil: (p) => void attese.push(p) }, ora, rendi: async (_u, s) => pagina(s, `giro ${++giri}`) });
    await chiedi(ORA);
    await Promise.all(attese);
    // (rilievo M3) Tre visite insieme alla pagina vecchia: un rinnovo solo.
    const vecchie = await Promise.all([chiedi(ORA + FRESCA_MS + 1000), chiedi(ORA + FRESCA_MS + 1000), chiedi(ORA + FRESCA_MS + 1000)]);
    expect(vecchie.map((v) => v.headers.get("x-werent-pagina"))).toEqual(["memoria-vecchia", "memoria-vecchia", "memoria-vecchia"]);
    expect(await vecchie[0]!.text()).toContain("giro 1");
    await Promise.all(attese);
    expect(giri).toBe(2);
    const rinnovata = await chiedi(ORA + FRESCA_MS + 2000);
    expect(rinnovata.headers.get("x-werent-pagina")).toBe("memoria");
    expect(await rinnovata.text()).toContain("giro 2");
    const sera = await chiedi(ORA + 20 * 3600_000);
    expect(sera.headers.get("x-werent-pagina")).toBe("memoria-vecchia");
    await Promise.all(attese);
    expect(giri).toBe(3);
    const dopodomani = await chiedi(ORA + 50 * 3600_000);
    expect(dopodomani.headers.get("x-werent-pagina")).toBe("nuova");
    expect(giri).toBe(4);
  });

  it("(rilievo A1) una pagina costruita senza i dati del gestionale non resta in memoria e non sostituisce quella buona", async () => {
    const { dati, memoria } = memoriaFinta();
    const attese: Promise<unknown>[] = [];
    let incompleta = true;
    const chiedi = (ora: number) =>
      conMemoriaPagine({ ...base, url: new URL("https://www.werentsrl.com/"), nonce: NONCE_A, memoria, ctx: { waitUntil: (p) => void attese.push(p) }, ora, rendi: async (_u, s) => (incompleta ? pagina(s, "senza sedi", { [INTESTAZIONE_INCOMPLETA]: "1" }) : pagina(s, "con le sedi")) });
    const prima = await chiedi(ORA);
    expect(prima.status).toBe(200);
    expect(prima.headers.has(INTESTAZIONE_INCOMPLETA)).toBe(false);
    expect(await prima.text()).toContain(`nonce="${NONCE_A}"`);
    expect(dati.size).toBe(0);
    incompleta = false;
    expect(await (await chiedi(ORA + 1)).text()).toContain("con le sedi");
    await Promise.all(attese);
    incompleta = true;
    expect(await (await chiedi(ORA + FRESCA_MS + 10)).text()).toContain("con le sedi");
    await Promise.all(attese);
    expect(await (await chiedi(ORA + FRESCA_MS + 20)).text()).toContain("con le sedi");
  });

  it("un errore o un rimando non restano in memoria e passano com'erano; il rinnovo fallito lascia la pagina di prima", async () => {
    const { dati, memoria } = memoriaFinta();
    const errore = await conMemoriaPagine({ ...base, url: new URL("https://www.werentsrl.com/x"), nonce: NONCE_A, memoria, ctx: null, ora: ORA, rendi: async (_u, s) => new Response(`<p nonce="${s}">no</p>`, { status: 404, headers: { "content-type": "text/html", "x-prova": "1" } }) });
    expect(errore.status).toBe(404);
    expect(errore.headers.get("x-prova")).toBe("1");
    expect(await errore.text()).toBe(`<p nonce="${NONCE_A}">no</p>`);
    // (rilievo M2) Il rimando riprende i parametri degli annunci tolti per il rendering.
    const rimando = await conMemoriaPagine({ ...base, url: new URL("https://www.werentsrl.com/contatti/?gclid=G1&utm_source=google"), nonce: NONCE_A, memoria, ctx: null, ora: ORA, rendi: async () => new Response(null, { status: 307, headers: { location: "/contatti" } }) });
    expect(rimando.status).toBe(307);
    expect(rimando.headers.get("location")).toBe("/contatti?gclid=G1&utm_source=google");
    expect(dati.size).toBe(0);

    const attese: Promise<unknown>[] = [];
    let rotto = false;
    const chiedi = (ora: number) =>
      conMemoriaPagine({ ...base, url: new URL("https://www.werentsrl.com/mensile"), nonce: NONCE_A, memoria, ctx: { waitUntil: (p) => void attese.push(p) }, ora, rendi: async (_u, s) => { if (rotto) throw new Error("gestionale giù"); return pagina(s, "buona"); } });
    await chiedi(ORA);
    await Promise.all(attese);
    rotto = true;
    const servita = await chiedi(ORA + FRESCA_MS + 1);
    expect(await servita.text()).toContain("buona");
    await Promise.all(attese);
    expect((await (await chiedi(ORA + FRESCA_MS + 2)).text())).toContain("buona");
  });

  it("i rimandi verso altri siti restano com'erano; quelli interni non raddoppiano i parametri", () => {
    const url = new URL("https://www.werentsrl.com/a?gclid=G&da=LIN");
    expect(rimandoConParametri("https://altro.example/x", url)).toBe("https://altro.example/x");
    expect(rimandoConParametri("/b?da=LIN", url)).toBe("/b?da=LIN&gclid=G");
    expect(rimandoConParametri("https://www.werentsrl.com/b", url)).toBe("https://www.werentsrl.com/b?gclid=G&da=LIN");
    // (seconda revisione, B1 e B2) Mai verso un altro sito; i valori ripetuti restano tutti.
    expect(rimandoConParametri("/.//altro.example", url)).toBe("/.//altro.example");
    expect(rimandoConParametri("/b", new URL("https://www.werentsrl.com/a?x=1&x=2"))).toBe("/b?x=1&x=2");
  });

  it("copia in memoria senza data o senza segnaposto: si ricostruisce; se la memoria non risponde si va avanti come prima", async () => {
    const { dati, memoria } = memoriaFinta();
    dati.set(chiavePagina(new URL("https://www.werentsrl.com/"), "b1"), { corpo: "vecchia", headers: [["content-type", "text/html"], ["x-werent-creata", "boh"]] });
    const r = await conMemoriaPagine({ ...base, url: new URL("https://www.werentsrl.com/"), nonce: NONCE_A, memoria, ctx: null, ora: ORA, rendi: async (_u, s) => pagina(s, "nuova") });
    expect(r.headers.get("x-werent-pagina")).toBe("nuova");
    const rotta: MemoriaPagine = { match: async () => { throw new Error("giù"); }, put: async () => { throw new Error("giù"); } };
    const attese: Promise<unknown>[] = [];
    const s = await conMemoriaPagine({ ...base, url: new URL("https://www.werentsrl.com/"), nonce: NONCE_A, memoria: rotta, ctx: { waitUntil: (p) => void attese.push(p) }, ora: ORA, rendi: async (_u, sp) => pagina(sp, "ok") });
    expect(s.status).toBe(200);
    expect(await s.text()).toContain(`nonce="${NONCE_A}"`);
    await Promise.all(attese);
  });
});
