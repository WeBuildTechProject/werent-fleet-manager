/**
 * Letture del gestionale tenute in memoria dal Worker (revisione del 16/12/2026): si tiene solo la risposta arrivata. Una
 * richiesta ferma non deve far aspettare il visitatore dopo; un errore non resta in memoria.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const TESTO = { tipo: "privacy", code: "P", version: "1", title: "Privacy", status: "approvato", effectiveFrom: "2026-12-16", publishedAt: null, format: "markdown", body: "Testo inventato", lang: "it" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("testo legale in memoria", () => {
  it("la richiesta ferma di un visitatore non blocca il successivo; poi la risposta arrivata si riusa", async () => {
    vi.stubEnv("WERENT_API_URL", "https://gestionale.prova.test");
    vi.stubEnv("WERENT_API_KEY", "wr_prova_chiave-finta");
    let chiamate = 0;
    vi.stubGlobal("fetch", async () => {
      chiamate++;
      // La prima resta ferma per sempre (visitatore che ha chiuso, gestionale lento).
      if (chiamate === 1) return new Promise(() => {});
      return new Response(JSON.stringify(TESTO), { status: 200, headers: { "content-type": "application/json" } });
    });
    const f = await import("./werent-booking.functions");
    void f.testoLegaleDalGestionale("privacy", 1_000);
    const secondo = await Promise.race([f.testoLegaleDalGestionale("privacy", 1_000), new Promise((ok) => setTimeout(() => ok("in attesa"), 500))]);
    expect(secondo).toMatchObject({ body: "Testo inventato" });
    expect(await f.testoLegaleDalGestionale("privacy", 1_500)).toMatchObject({ body: "Testo inventato" });
    expect(chiamate).toBe(2);
    vi.unstubAllEnvs();
  });

  it("un errore non resta in memoria", async () => {
    vi.stubEnv("WERENT_API_URL", "https://gestionale.prova.test");
    vi.stubEnv("WERENT_API_KEY", "wr_prova_chiave-finta");
    let chiamate = 0;
    vi.stubGlobal("fetch", async () => {
      chiamate++;
      const corpo = chiamate === 1 ? { ...TESTO, body: "" } : TESTO;
      return new Response(JSON.stringify(corpo), { status: 200, headers: { "content-type": "application/json" } });
    });
    const f = await import("./werent-booking.functions");
    await expect(f.testoLegaleDalGestionale("cookie", 1_000)).rejects.toMatchObject({ code: "testo_vuoto" });
    expect(await f.testoLegaleDalGestionale("cookie", 1_000)).toMatchObject({ body: "Testo inventato" });
    vi.unstubAllEnvs();
  });
});
