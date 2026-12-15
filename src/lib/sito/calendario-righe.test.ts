import { describe, expect, it } from "vitest";

import { fileCalendario } from "./calendario";
import { RIGHE_TRADOTTE, nomeRiga } from "./righe";

const LINGUE = ["it", "en", "de", "es", "fr", "pt", "ru", "ar", "zh"] as const;

describe("file del calendario", () => {
  const f = fileCalendario(
    {
      codice: "WR-2026-000123",
      titolo: "WeRent · Ritiro, auto",
      luogo: "Cagliari Elmas; Terminal A",
      dal: "2026-12-20T09:00:00.000Z",
      al: "2026-12-23T09:00:00.000Z",
    },
    new Date("2026-12-15T22:00:00Z"),
  );
  it("orari in UTC, testi protetti, righe con CRLF", () => {
    expect(f).toContain("DTSTART:20261220T090000Z\r\n");
    expect(f).toContain("DTEND:20261223T090000Z\r\n");
    expect(f).toContain("SUMMARY:WeRent · Ritiro\\, auto");
    expect(f).toContain("LOCATION:Cagliari Elmas\\; Terminal A");
  });
  it("le righe lunghe si spezzano entro 75 byte", () => {
    const x = fileCalendario({
      codice: "A",
      titolo: "取车".repeat(60),
      luogo: "",
      dal: "2026-12-20T09:00:00Z",
      al: "2026-12-20T09:00:00Z",
    });
    for (const r of x.split("\r\n"))
      expect(new TextEncoder().encode(r).length).toBeLessThanOrEqual(75);
  });
});

describe("righe del prezzo nella lingua della pagina", () => {
  it("ogni codice del gestionale ha il testo nelle 9 lingue", async () => {
    for (const l of LINGUE) {
      const d = (await import(`../../i18n/sito/${l}.json`)).default as Record<string, string>;
      for (const c of RIGHE_TRADOTTE) expect(d[`sito.riga.${c}`], `${l} ${c}`).toBeTruthy();
    }
  });
  it("italiano e inglese tengono il testo del gestionale, le altre lingue traducono dal codice", () => {
    const t = (k: string) => `[${k}]`;
    const tp = (k: string, n: number) => `${n} ${k}`;
    const r = (code: string | null, label: string, lingua: "it" | "de", quantity = 1) =>
      nomeRiga({ kind: "", code, label, quantity }, lingua, t, tp);
    expect(r("eta", "Supplemento età", "it")).toBe("Supplemento età");
    expect(r("eta", "Age surcharge", "de")).toBe("[sito.riga.eta]");
    expect(r("noleggio", "Rental, 3 days", "de", 3)).toBe(
      "[sito.riga.noleggio] · 3 plurale.giorni",
    );
    expect(r("sconto_anticipo", "Early booking discount (10%)", "de")).toBe(
      "[sito.riga.sconto_anticipo] (10%)",
    );
    expect(r("sconto_coupon", "ESTATE (5%)", "de")).toBe("ESTATE (5%)");
    expect(r("GPS", "Navi", "de")).toBe("Navi");
    expect(r(null, "x", "de")).toBe("x");
  });
  it("righe senza code (GET /bookings/:code prima della 1.0.267): il codice si ricava da tipo e testo", () => {
    const t = (k: string, v?: Record<string, string | number>) => (v ? `[${k} ${v["nome"]}]` : `[${k}]`);
    const r = (kind: string, label: string, quantity = 1) =>
      nomeRiga({ kind, label, quantity }, "ru", t, (k, n) => `${n} ${k}`);
    expect(r("noleggio", "Rental, 3 days", 3)).toBe("[sito.riga.noleggio] · 3 plurale.giorni");
    expect(r("protezione", "Protection Plus", 3)).toBe("[sito.riga.protezione Plus]");
    expect(r("one_way", "Drop-off at a different branch (one way)")).toBe("[sito.riga.one_way]");
    expect(r("fuori_orario", "After-hours pick-up")).toBe("[sito.riga.fuori_orario_ritiro]");
    expect(r("fuori_orario", "After-hours drop-off")).toBe("[sito.riga.fuori_orario_riconsegna]");
    expect(r("sconto", "Early booking discount (10%)")).toBe("[sito.riga.sconto_anticipo] (10%)");
    expect(r("sconto", "Coupon ESTATE (5%)")).toBe("Coupon ESTATE (5%)");
    expect(r("extra", "Child seat")).toBe("Child seat");
  });
});
