// Limite al corpo delle richieste prima della validazione (16/12/2026). Dati inventati.
import { describe, expect, it, vi } from "vitest";

import server from "../server";
import { conLimite, LIMITE_INTERNO, LIMITE_MODULI, limiteCorpo } from "./limite-corpo";
import { MAX_FILE } from "./sito/file";

const URL_SITO = "https://www.werentsrl.com";
const FUNZIONE = "/_serverFn/abc123";
const chiedi = (p: string, headers: Record<string, string> = {}, body: BodyInit = "{}") =>
  new Request(URL_SITO + p, { method: "POST", headers, body });

/** Corpo a pezzi da 16 KB, senza dimensione dichiarata; conta quanti ne vengono chiesti. */
function aPezzi(p: string, quanti: number) {
  const stato = { dati: 0, chiuso: false };
  const body = new ReadableStream<Uint8Array>(
    {
      pull(c) {
        if (stato.dati >= quanti) return c.close();
        stato.dati++;
        c.enqueue(new Uint8Array(16 * 1024).fill(97));
      },
      cancel() {
        stato.chiuso = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { stato, request: new Request(URL_SITO + p, { method: "POST", body, duplex: "half" } as RequestInit) };
}

describe("limite per percorso", () => {
  it("moduli piccoli, file quanto serve, pagine interne e notifiche in mezzo", () => {
    expect(limiteCorpo(chiedi(FUNZIONE))).toBe(LIMITE_MODULI);
    expect(limiteCorpo(chiedi("/qualunque"))).toBe(LIMITE_MODULI);
    for (const p of ["/api/sito/checkin/WR-2026-000001/documenti?n=1&kind=x", "/api/sito/area/documenti", "/api/sito/area/segnalazioni?code=RS"]) expect(limiteCorpo(chiedi(p)), p).toBe(MAX_FILE);
    expect(limiteCorpo(chiedi("/api/public/stripe/webhook"))).toBe(LIMITE_INTERNO);
    expect(limiteCorpo(chiedi(FUNZIONE, { authorization: "Bearer inventato" }))).toBe(LIMITE_INTERNO);
    // L'intestazione non alza il limite fuori dalle funzioni.
    expect(limiteCorpo(chiedi("/prenota", { authorization: "Bearer inventato" }))).toBe(LIMITE_MODULI);
  });
});

describe("controllo", () => {
  it("dimensione dichiarata: al limite passa intatta, un byte in più è 413", async () => {
    const giusta = chiedi(FUNZIONE, { "content-length": String(LIMITE_MODULI) });
    expect(await conLimite(giusta)).toEqual({ ok: true, request: giusta });
    const r = await conLimite(chiedi(FUNZIONE, { "content-length": String(LIMITE_MODULI + 1) }));
    expect(!r.ok && r.risposta.status).toBe(413);
  });

  it("corpo a pezzi senza dimensione: si ferma appena passa il limite", async () => {
    const { request, stato } = aPezzi(FUNZIONE, 1000);
    const r = await conLimite(request);
    expect(!r.ok && r.risposta.status).toBe(413);
    expect(stato.dati).toBeLessThanOrEqual(6);
    expect(stato.chiuso).toBe(true);
  });

  it("corpo a pezzi sotto il limite: arriva uguale, con metodo e intestazioni", async () => {
    const r = await conLimite(aPezzi(FUNZIONE, 3).request);
    if (!r.ok) throw new Error("rifiutata");
    expect([r.request.method, r.request.url]).toEqual(["POST", URL_SITO + FUNZIONE]);
    expect(await r.request.text()).toBe("a".repeat(48 * 1024));
    const foto = await conLimite(aPezzi("/api/sito/area/documenti", 100).request);
    expect(foto.ok).toBe(true);
  });

  it("ingresso del sito: 413 con gli header di sicurezza, prima di qualunque funzione", async () => {
    const fetchFinto = vi.fn();
    vi.stubGlobal("fetch", fetchFinto);
    const r = await server.fetch(aPezzi(FUNZIONE, 1000).request, {}, {});
    expect([r.status, r.headers.get("x-content-type-options")]).toEqual([413, "nosniff"]);
    expect(await r.json()).toEqual({ ok: false, code: "file_too_large" });
    expect(fetchFinto).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
