import { describe, expect, it } from "vitest";

import { FRESCA_MS, NONCE_SEGNAPOSTO, chiavePagina, conMemoriaPagine, daTenere, senzaTracciamento, type MemoriaPagine } from "./cache-pagine";
import { nonceValido } from "./nonce";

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

const pagina = (testo: string, extra: Record<string, string> = {}) =>
  new Response(`<html><script nonce="${NONCE_SEGNAPOSTO}">1</script>${testo}</html>`, { headers: { "content-type": "text/html; charset=utf-8", ...extra } });
const ORA = Date.parse("2026-12-18T12:00:00Z");
const NONCE_A = "AAAAAAAAAAAAAAAAAAAAAAAA";
const NONCE_B = "BBBBBBBBBBBBBBBBBBBBBBBB";

describe("memoria delle pagine pubbliche (errori 503 del 18/12/2026)", () => {
  it("il segnaposto è un nonce che il router accetta", () => {
    expect(nonceValido(NONCE_SEGNAPOSTO)).toBe(NONCE_SEGNAPOSTO);
  });

  it("i parametri degli annunci non entrano nella chiave né nel rendering; gli altri sì, in ordine", () => {
    const url = new URL("https://www.werentsrl.com/sedi/lin?utm_source=google&gclid=TEST&da=LIN&gbraid=x&a=1#su");
    expect(senzaTracciamento(url).toString()).toBe("https://www.werentsrl.com/sedi/lin?a=1&da=LIN");
    expect(chiavePagina(url, "b1")).toBe("https://www.werentsrl.com/__pagine/b1/sedi/lin?a=1&da=LIN");
    expect(chiavePagina(new URL("https://www.werentsrl.com/?gclid=A&utm_campaign=x"), "b1")).toBe(chiavePagina(new URL("https://www.werentsrl.com/?wbraid=B"), "b1"));
    expect(chiavePagina(new URL("https://www.werentsrl.com/"), "b1")).not.toBe(chiavePagina(new URL("https://www.werentsrl.com/"), "b2"));
    expect(chiavePagina(new URL(`https://www.werentsrl.com/?x=${"y".repeat(300)}`), "b1")).toBeNull();
    expect(url.searchParams.get("gclid")).toBe("TEST");
  });

  it("si tengono solo pagine riuscite, HTML, senza cookie e non private", () => {
    expect(daTenere(pagina("a"))).toBe(true);
    expect(daTenere(new Response("x", { status: 404, headers: { "content-type": "text/html" } }))).toBe(false);
    expect(daTenere(new Response(null, { status: 301, headers: { location: "/" } }))).toBe(false);
    expect(daTenere(pagina("a", { "set-cookie": "s=1" }))).toBe(false);
    expect(daTenere(pagina("a", { "cache-control": "private, no-store" }))).toBe(false);
    expect(daTenere(new Response("{}", { headers: { "content-type": "application/json" } }))).toBe(false);
  });

  it("prima visita: costruisce e mette in memoria; seconda: dalla memoria, con un nonce suo e senza ricostruire", async () => {
    const { dati, memoria } = memoriaFinta();
    let giri = 0;
    const chiedi = (nonce: string, url: string, ora = ORA) =>
      conMemoriaPagine({ url: new URL(url), build: "b1", nonce, memoria, ctx: null, ora, rendi: async (u) => pagina(`giro ${++giri} ${u.search}`, { "cache-control": "no-cache" }) });
    const prima = await chiedi(NONCE_A, "https://www.werentsrl.com/?gclid=UNO");
    expect(prima.headers.get("x-werent-pagina")).toBe("nuova");
    expect(prima.headers.get("cache-control")).toBe("no-cache");
    const testoPrima = await prima.text();
    expect(testoPrima).toContain(`nonce="${NONCE_A}"`);
    expect(testoPrima).not.toContain(NONCE_SEGNAPOSTO);
    expect(testoPrima).not.toContain("UNO");
    expect([...dati.values()][0]!.corpo).toContain(NONCE_SEGNAPOSTO);

    const seconda = await chiedi(NONCE_B, "https://www.werentsrl.com/?gclid=DUE&utm_source=google", ORA + 60_000);
    expect(seconda.headers.get("x-werent-pagina")).toBe("memoria");
    expect(seconda.headers.get("cache-control")).toBe("no-cache");
    expect(seconda.headers.has("x-werent-creata")).toBe(false);
    const testo = await seconda.text();
    expect(testo).toContain(`nonce="${NONCE_B}"`);
    expect(testo).toContain("giro 1");
    expect(giri).toBe(1);
  });

  it("dopo 5 minuti serve ancora quella in memoria e la rinnova in sottofondo; oltre le 24 ore la ricostruisce", async () => {
    const { memoria } = memoriaFinta();
    let giri = 0;
    const attese: Promise<unknown>[] = [];
    const chiedi = (ora: number) =>
      conMemoriaPagine({ url: new URL("https://www.werentsrl.com/furgoni"), build: "b1", nonce: NONCE_A, memoria, ctx: { waitUntil: (p) => void attese.push(p) }, ora, rendi: async () => pagina(`giro ${++giri}`) });
    await chiedi(ORA);
    await Promise.all(attese);
    const vecchia = await chiedi(ORA + FRESCA_MS + 1000);
    expect(vecchia.headers.get("x-werent-pagina")).toBe("memoria-vecchia");
    expect(await vecchia.text()).toContain("giro 1");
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

  it("un errore o un rimando non restano in memoria e passano com'erano; il rinnovo fallito lascia la pagina di prima", async () => {
    const { dati, memoria } = memoriaFinta();
    const errore = await conMemoriaPagine({ url: new URL("https://www.werentsrl.com/x"), build: "b1", nonce: NONCE_A, memoria, ctx: null, ora: ORA, rendi: async () => new Response(`<p nonce="${NONCE_SEGNAPOSTO}">no</p>`, { status: 404, headers: { "content-type": "text/html" } }) });
    expect(errore.status).toBe(404);
    expect(await errore.text()).toContain(NONCE_A);
    const rimando = await conMemoriaPagine({ url: new URL("https://www.werentsrl.com/y"), build: "b1", nonce: NONCE_A, memoria, ctx: null, ora: ORA, rendi: async () => new Response(null, { status: 307, headers: { location: "/" } }) });
    expect(rimando.status).toBe(307);
    expect(dati.size).toBe(0);

    const attese: Promise<unknown>[] = [];
    let rotto = false;
    const chiedi = (ora: number) =>
      conMemoriaPagine({ url: new URL("https://www.werentsrl.com/mensile"), build: "b1", nonce: NONCE_A, memoria, ctx: { waitUntil: (p) => void attese.push(p) }, ora, rendi: async () => { if (rotto) throw new Error("gestionale giù"); return pagina("buona"); } });
    await chiedi(ORA);
    await Promise.all(attese);
    rotto = true;
    const servita = await chiedi(ORA + FRESCA_MS + 1);
    expect(await servita.text()).toContain("buona");
    await Promise.all(attese);
    expect((await (await chiedi(ORA + FRESCA_MS + 2)).text())).toContain("buona");
  });

  it("se la memoria di Cloudflare non risponde si va avanti come prima", async () => {
    const memoria: MemoriaPagine = { match: async () => { throw new Error("giù"); }, put: async () => { throw new Error("giù"); } };
    const r = await conMemoriaPagine({ url: new URL("https://www.werentsrl.com/"), build: "b1", nonce: NONCE_A, memoria, ctx: null, ora: ORA, rendi: async () => pagina("ok") });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain(`nonce="${NONCE_A}"`);
  });
});
